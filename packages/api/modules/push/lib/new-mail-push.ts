import {
	claimEmailPush,
	db,
	getBlockedSenderEmails,
	getEmailPushContext,
	listEnabledPushTokens,
} from "@repo/database";
import { logger } from "@repo/logs";
import { indexMailboxDirectory } from "../../directory/lib/directory-service";
import { isPushConfigured } from "./fcm";
import { decidePush, previewContent } from "./preferences";
import {
	MAX_PUSHES_PER_SYNC,
	pushContent,
	senderDisplayName,
	shouldPush,
} from "./push-rules";
import { loadNotificationPrefs, sendToUser } from "./send-to-user";

export interface NewMailForPush {
	id: string;
	from: string;
	fromEmail: string;
	subject: string;
	snippet: string;
	labelIds: string[];
	date: Date;
}

/**
 * Sends "new email" notifications to the mailbox owner's phones for mail a
 * sync just stored, following their notification preferences. Each email is
 * claimed in email_push_log first (even when preferences suppress it), so it
 * is considered at most once no matter how many syncs, webhooks or servers
 * see it. Only the mailbox's owner (mailbox.userId) is ever notified.
 */
export async function pushNewEmails(
	mailbox: { id: string; userId: string; email: string },
	emails: NewMailForPush[],
): Promise<number> {
	if (emails.length === 0 || !isPushConfigured()) {
		return 0;
	}
	const now = new Date();
	const blocked = new Set(await getBlockedSenderEmails(mailbox.id));
	const candidates = emails
		.filter((e) =>
			shouldPush(e, {
				mailboxEmail: mailbox.email,
				blocked,
				now: now.getTime(),
			}),
		)
		.sort((a, b) => b.date.getTime() - a.date.getTime())
		.slice(0, MAX_PUSHES_PER_SYNC);
	if (candidates.length === 0) {
		return 0;
	}
	if ((await listEnabledPushTokens(mailbox.userId)).length === 0) {
		return 0;
	}
	const prefs = await loadNotificationPrefs(mailbox.userId);

	// The conversation id comes from the directory; index the new mail first.
	try {
		await indexMailboxDirectory(mailbox);
	} catch {
		// Notifications still go out; tapping opens the chat list instead.
	}
	const categories = new Map(
		(
			await db.email.findMany({
				where: {
					mailboxId: mailbox.id,
					id: { in: candidates.map((c) => c.id) },
				},
				select: { id: true, category: true },
			})
		).map((r) => [r.id, r.category]),
	);

	let sent = 0;
	for (const email of candidates) {
		if (!(await claimEmailPush(mailbox.id, email.id))) {
			continue; // Already handled (another sync, webhook or server).
		}
		const decision = decidePush(prefs, "new_email", now, {
			fromEmail: email.fromEmail,
			labelIds: email.labelIds,
			category: categories.get(email.id),
			labelNames: email.labelIds,
		});
		if (!decision.send) {
			continue;
		}
		const ctx = await getEmailPushContext(mailbox.id, email.id);
		const senderName = senderDisplayName({
			senderCustomName: ctx?.senderIdentity?.customName,
			orgCustomName: ctx?.organization?.customName,
			senderDisplayName: ctx?.senderIdentity?.displayName,
			orgName:
				ctx?.organization?.kind === "organization"
					? ctx.organization.name
					: null,
			from: email.from,
			fromEmail: email.fromEmail,
		});
		const full = pushContent({
			senderName,
			subject: email.subject,
			preview: email.snippet,
		});
		const content = previewContent(prefs, {
			...full,
			senderName,
			subject: email.subject,
		});
		sent += await sendToUser(mailbox.userId, {
			...content,
			data: {
				type: "new_email",
				mailboxId: mailbox.id,
				messageId: email.id,
				organizationId: ctx?.organizationId ?? "",
				receivedAt: email.date.toISOString(),
			},
			tag: email.id,
			channelId: decision.channelId,
			silent: decision.silent,
		});
	}
	if (sent > 0) {
		logger.info("[push] new-mail notifications sent", {
			mailboxId: mailbox.id,
			count: sent,
		});
	}
	return sent;
}

/**
 * "Rules handled N new emails" — only for users who turned rule alerts on.
 * Claimed per history range so a range alerts once.
 */
export async function pushRuleAlert(
	mailbox: { id: string; userId: string },
	matchedCount: number,
	claimKey: string,
): Promise<void> {
	if (matchedCount === 0 || !isPushConfigured()) {
		return;
	}
	const prefs = await loadNotificationPrefs(mailbox.userId);
	const decision = decidePush(prefs, "rules", new Date());
	if (
		!decision.send ||
		!(await claimEmailPush(mailbox.id, `rules:${claimKey}`))
	) {
		return;
	}
	await sendToUser(mailbox.userId, {
		title: "Rules ran on new mail",
		body:
			matchedCount === 1
				? "Your rules handled 1 new email."
				: `Your rules handled ${matchedCount} new emails.`,
		data: { type: "rules", mailboxId: mailbox.id },
		tag: `rules-${mailbox.id}`,
		channelId: decision.channelId,
		silent: decision.silent,
	});
}
