import {
	claimOffDutyReply,
	db,
	getOffDutySettings,
	releaseOffDutyReply,
} from "@repo/database";
import { logger } from "@repo/logs";
import { sendEmailForMailbox } from "../../mailboxes/lib/email-sender";
import {
	buildOffDutyReply,
	type IncomingForOffDuty,
	type OffDutyConfig,
	offDutySkipReason,
} from "./decision";

export interface OffDutyMailbox {
	id: string;
	userId: string;
	email: string;
	accountId: string;
}

export interface OffDutyIncoming extends IncomingForOffDuty {
	id: string;
}

const AUTO_REPLY_HEADERS = [
	"Auto-Submitted: auto-replied",
	"X-Auto-Response-Suppress: All",
	"Precedence: auto_reply",
];

async function isKnownContact(userId: string, address: string) {
	const saved = await db.savedContact.findUnique({
		where: { userId_email: { userId, email: address } },
		select: { id: true },
	});
	return !!saved;
}

/**
 * Sends the out-of-office reply for new Gmail mail. Best-effort: a failure
 * here never blocks syncing. At most one reply per sender per cooldown.
 */
export async function sendOffDutyReplies(
	mailbox: OffDutyMailbox,
	emails: OffDutyIncoming[],
): Promise<number> {
	if (emails.length === 0) {
		return 0;
	}
	const row = await getOffDutySettings(mailbox.userId);
	if (!row?.enabled) {
		return 0;
	}
	const config: OffDutyConfig = {
		enabled: row.enabled,
		subject: row.subject,
		body: row.body,
		startsAt: row.startsAt,
		endsAt: row.endsAt,
		includeReturnDate: row.includeReturnDate,
		replyTo: row.replyTo === "contacts" ? "contacts" : "everyone",
		cooldownHours: row.cooldownHours,
		timeZone: row.timeZone,
		activatedAt: row.activatedAt,
	};
	const now = new Date();
	let sent = 0;
	for (const email of emails) {
		const address = email.fromEmail.trim().toLowerCase();
		try {
			const known =
				config.replyTo === "contacts"
					? await isKnownContact(mailbox.userId, address)
					: true;
			if (offDutySkipReason(email, mailbox.email, config, now, known)) {
				continue;
			}
			if (
				!(await claimOffDutyReply(
					mailbox.userId,
					address,
					config.cooldownHours,
					now,
				))
			) {
				continue;
			}
			const reply = buildOffDutyReply(config, email.subject);
			try {
				await sendEmailForMailbox("GOOGLE", {
					accountId: mailbox.accountId,
					from: mailbox.email,
					to: address,
					subject: reply.subject,
					body: reply.body,
					extraHeaders: AUTO_REPLY_HEADERS,
				});
				sent++;
			} catch (error) {
				await releaseOffDutyReply(mailbox.userId, address);
				throw error;
			}
		} catch (error) {
			logger.warn("[off-duty] Couldn't send auto-reply", {
				mailboxId: mailbox.id,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}
	return sent;
}
