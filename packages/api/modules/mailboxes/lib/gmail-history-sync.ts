import {
	type OffDutyIncoming,
	sendOffDutyReplies,
} from "../../offduty/lib/auto-reply";
import { db, getBlockedSenderEmails, upsertEmail } from "@repo/database";
import { logger } from "@repo/logs";
import { canUseRuleEngine } from "@repo/payments/lib/plan-limits";
import { resolveUserPlan } from "../../payments/lib/resolve-plan";
import {
	type NewMailForPush,
	pushNewEmails,
	pushRuleAlert,
} from "../../push/lib/new-mail-push";
import type { ParsedEmail } from "./email-parser";
import { getCurrentHistoryId, listHistory } from "./gmail-client";
import { getMailProvider } from "./mail-provider";
import { processMessages } from "./rule-engine";

/** History pages read per run (500 records each) — bounds one run's work. */
const MAX_HISTORY_PAGES = 10;
const FETCH_CONCURRENCY = 5;

export interface GmailHistoryMailbox {
	id: string;
	accountId: string;
	email: string;
	userId: string;
	lastHistoryId: string | null;
}

export interface GmailHistorySyncResult {
	initialized: boolean;
	newMessages: number;
	labelChanges: number;
	blocked: number;
	rulesRun: boolean;
}

const EMPTY: GmailHistorySyncResult = {
	initialized: false,
	newMessages: 0,
	labelChanges: 0,
	blocked: 0,
	rulesRun: false,
};

const inFlight = new Set<string>();

/**
 * Pull-based Gmail sync from the history API — the same data the Pub/Sub
 * webhook delivers, so it works when push notifications aren't set up:
 *
 *  - read/unread and label changes made in Gmail are mirrored locally;
 *  - new messages (incoming and sent) are stored;
 *  - new mail from a blocked sender is moved to Spam in Gmail;
 *  - enabled rules run on new incoming mail (once per message — the rule
 *    engine skips messages it already logged).
 *
 * Several servers share one database, so a run claims its history range by
 * compare-and-set on `lastHistoryId` before doing any work; whoever loses
 * the race skips that range.
 */
export async function syncGmailHistory(
	mailbox: GmailHistoryMailbox,
): Promise<GmailHistorySyncResult> {
	if (inFlight.has(mailbox.id)) {
		return EMPTY;
	}
	inFlight.add(mailbox.id);
	try {
		return await runHistorySync(mailbox);
	} finally {
		inFlight.delete(mailbox.id);
	}
}

async function runHistorySync(
	mailbox: GmailHistoryMailbox,
): Promise<GmailHistorySyncResult> {
	const startId = mailbox.lastHistoryId;
	if (!startId) {
		const current = await getCurrentHistoryId(mailbox.accountId);
		if (current) {
			await db.mailbox.updateMany({
				where: { id: mailbox.id, lastHistoryId: null },
				data: { lastHistoryId: current },
			});
		}
		return { ...EMPTY, initialized: true };
	}

	const newIds = new Set<string>();
	const labelUpdates = new Map<string, string[]>();
	let latest = startId;
	try {
		let pageToken: string | undefined;
		for (let page = 0; page < MAX_HISTORY_PAGES; page++) {
			const res = await listHistory(mailbox.accountId, startId, {
				historyTypes: ["messageAdded", "labelAdded", "labelRemoved"],
				maxResults: 500,
				pageToken,
			});
			latest = res.historyId ?? latest;
			for (const record of res.history ?? []) {
				for (const added of record.messagesAdded ?? []) {
					if (added.message?.id) {
						newIds.add(added.message.id);
					}
				}
				for (const changed of [
					...(record.labelsAdded ?? []),
					...(record.labelsRemoved ?? []),
				]) {
					if (changed.message?.id && changed.message.labelIds) {
						labelUpdates.set(
							changed.message.id,
							changed.message.labelIds,
						);
					}
				}
			}
			pageToken = res.nextPageToken ?? undefined;
			if (!pageToken) {
				break;
			}
		}
	} catch (error) {
		if (isNotFound(error)) {
			// History older than ~a week expires; restart from "now".
			const current = await getCurrentHistoryId(mailbox.accountId);
			if (current) {
				await db.mailbox.updateMany({
					where: { id: mailbox.id, lastHistoryId: startId },
					data: { lastHistoryId: current },
				});
			}
			logger.warn("[gmail-history] History expired; restarted", {
				mailboxId: mailbox.id,
			});
			return EMPTY;
		}
		throw error;
	}

	if (latest === startId && newIds.size === 0 && labelUpdates.size === 0) {
		return EMPTY;
	}

	// Claim the range; another server may already be on it.
	const claimed = await db.mailbox.updateMany({
		where: { id: mailbox.id, lastHistoryId: startId },
		data: { lastHistoryId: latest },
	});
	if (claimed.count === 0) {
		return EMPTY;
	}

	let labelChanges = 0;
	for (const [messageId, labelIds] of labelUpdates) {
		if (newIds.has(messageId)) {
			continue;
		}
		const { count } = await db.email.updateMany({
			where: { id: messageId, mailboxId: mailbox.id },
			data: { labelIds, isUnread: labelIds.includes("UNREAD") },
		});
		labelChanges += count;
	}

	const provider = getMailProvider("GOOGLE");
	const blocked = new Set(await getBlockedSenderEmails(mailbox.id));
	const ruleCandidates: string[] = [];
	const incoming: NewMailForPush[] = [];
	const offDutyCandidates: OffDutyIncoming[] = [];
	let stored = 0;
	let blockedCount = 0;
	const ids = [...newIds];
	for (let i = 0; i < ids.length; i += FETCH_CONCURRENCY) {
		await Promise.all(
			ids.slice(i, i + FETCH_CONCURRENCY).map(async (id) => {
				let email: ParsedEmail;
				try {
					email = await provider.getParsedMessage(
						mailbox.accountId,
						id,
					);
				} catch (error) {
					// Deleted before we got to it, or a transient error.
					logger.warn("[gmail-history] Couldn't fetch message", {
						mailboxId: mailbox.id,
						messageId: id,
						error:
							error instanceof Error
								? error.message
								: String(error),
					});
					return;
				}
				const isSent =
					email.labelIds.includes("SENT") ||
					email.fromEmail.toLowerCase() ===
						mailbox.email.toLowerCase();
				let labelIds = email.labelIds;
				if (!isSent && blocked.has(email.fromEmail.toLowerCase())) {
					try {
						await provider.markSpam(mailbox.accountId, id);
						labelIds = [
							...labelIds.filter((l) => l !== "INBOX"),
							"SPAM",
						];
						blockedCount++;
					} catch (error) {
						logger.warn(
							"[gmail-history] Couldn't move blocked mail to Spam",
							{
								mailboxId: mailbox.id,
								messageId: id,
								error:
									error instanceof Error
										? error.message
										: String(error),
							},
						);
					}
				} else if (!isSent && !labelIds.includes("DRAFT")) {
					ruleCandidates.push(id);
					offDutyCandidates.push({
						id: email.id,
						from: email.from,
						fromEmail: email.fromEmail,
						subject: email.subject,
						date: email.date,
						labelIds,
						headers: email.headers,
					});
					incoming.push({
						id: email.id,
						from: email.from,
						fromEmail: email.fromEmail,
						subject: email.subject,
						snippet: email.snippet,
						labelIds,
						date: email.date,
					});
				}
				await upsertEmail({
					id: email.id,
					mailboxId: mailbox.id,
					threadId: email.threadId,
					from: email.from,
					fromEmail: email.fromEmail,
					to: email.to,
					subject: email.subject,
					snippet: email.snippet,
					bodyText: email.bodyText,
					bodyHtml: email.bodyHtml,
					labelIds,
					isUnread: labelIds.includes("UNREAD"),
					internalDate: email.date,
					attachmentCount: email.attachments.length,
					attachments: email.attachments,
				});
				stored++;
			}),
		);
	}

	let rulesRun = false;
	if (ruleCandidates.length > 0) {
		const [planId, ruleCount] = await Promise.all([
			resolveUserPlan(mailbox.userId),
			db.rule.count({ where: { mailboxId: mailbox.id, enabled: true } }),
		]);
		if (ruleCount > 0 && canUseRuleEngine(planId)) {
			await processMessages({
				id: mailbox.id,
				email: mailbox.email,
				accountId: mailbox.accountId,
				userId: mailbox.userId,
				provider: "GOOGLE",
				messageIds: ruleCandidates,
			});
			rulesRun = true;
			// Optional "rules ran" alert (off unless the user turned it on).
			try {
				const matched = await db.ruleExecutionLog.count({
					where: {
						mailboxId: mailbox.id,
						messageId: { in: ruleCandidates },
						status: "matched",
					},
				});
				await pushRuleAlert(mailbox, matched, `${startId}-${latest}`);
			} catch {
				// Alerts are best-effort.
			}
		}
	}

	// Out-of-office replies (only if the user turned Off Duty on).
	if (offDutyCandidates.length > 0) {
		await sendOffDutyReplies(mailbox, offDutyCandidates).catch(
			() => 0,
		);
	}

	// Push after rules ran, with the labels as they are now — mail a rule
	// archived or marked read doesn't notify.
	if (incoming.length > 0) {
		try {
			const current = await db.email.findMany({
				where: {
					mailboxId: mailbox.id,
					id: { in: incoming.map((e) => e.id) },
				},
				select: { id: true, labelIds: true },
			});
			const labelsNow = new Map(current.map((e) => [e.id, e.labelIds]));
			await pushNewEmails(
				mailbox,
				incoming.map((e) => ({
					...e,
					labelIds: labelsNow.get(e.id) ?? e.labelIds,
				})),
			);
		} catch (error) {
			logger.warn("[gmail-history] Push notifications failed", {
				mailboxId: mailbox.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}

	logger.info("[gmail-history] Synced", {
		mailboxId: mailbox.id,
		newMessages: stored,
		labelChanges,
		blocked: blockedCount,
		rulesRun,
	});
	return {
		initialized: false,
		newMessages: stored,
		labelChanges,
		blocked: blockedCount,
		rulesRun,
	};
}

function isNotFound(error: unknown) {
	if (!(error instanceof Error)) {
		return false;
	}
	const e = error as Error & { code?: unknown; status?: unknown };
	return (
		e.code === 404 ||
		e.status === 404 ||
		e.message.includes("404") ||
		e.message.toLowerCase().includes("not found")
	);
}
