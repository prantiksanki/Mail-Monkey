import { timingSafeEqual } from "node:crypto";
import { getMailboxByEmail } from "@repo/database";
import { logger } from "@repo/logs";
import { google } from "googleapis";
import { syncGmailHistory } from "../lib/gmail-history-sync";
import { notifyMailboxClients } from "../lib/inbox-notifier";

interface PubSubPush {
	message: { data: string; messageId: string };
	subscription: string;
}

interface GmailNotification {
	emailAddress: string;
	historyId: number;
}

function sameSecret(a: string, b: string) {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Only Google's Pub/Sub may trigger a sync. Two independent checks, each
 * enabled by its env var (configure at least one in production):
 *  - GOOGLE_PUBSUB_VERIFICATION_TOKEN: the push subscription URL carries
 *    `?token=<value>`.
 *  - GOOGLE_PUBSUB_PUSH_AUDIENCE: the subscription uses OIDC push auth; the
 *    Bearer token must be a Google-signed ID token for this audience (and,
 *    with GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT, from that service account).
 */
async function isFromPubSub(req: Request): Promise<boolean> {
	const token = process.env.GOOGLE_PUBSUB_VERIFICATION_TOKEN;
	const audience = process.env.GOOGLE_PUBSUB_PUSH_AUDIENCE;
	if (!token && !audience) {
		logger.warn(
			"[gmail-webhook] Unauthenticated push accepted — set GOOGLE_PUBSUB_VERIFICATION_TOKEN or GOOGLE_PUBSUB_PUSH_AUDIENCE",
		);
		return true;
	}
	if (token) {
		const given = new URL(req.url).searchParams.get("token") ?? "";
		if (!sameSecret(given, token)) {
			return false;
		}
	}
	if (audience) {
		const bearer = req.headers
			.get("authorization")
			?.replace(/^Bearer\s+/i, "");
		if (!bearer) {
			return false;
		}
		try {
			const ticket = await new google.auth.OAuth2().verifyIdToken({
				idToken: bearer,
				audience,
			});
			const payload = ticket.getPayload();
			const expected = process.env.GOOGLE_PUBSUB_PUSH_SERVICE_ACCOUNT;
			if (
				!payload?.email_verified ||
				(expected && payload.email !== expected)
			) {
				return false;
			}
		} catch {
			return false;
		}
	}
	return true;
}

/**
 * Gmail push (users.watch → Pub/Sub → here). Acknowledges at once, then runs
 * the same history sync as the poller: stores new mail, mirrors read/label
 * changes, runs rules and sends new-mail push notifications. The history
 * claim and email_push_log keep push + polling from doing anything twice.
 */
export async function gmailWebhookHandler(req: Request): Promise<Response> {
	if (!(await isFromPubSub(req))) {
		logger.warn("[gmail-webhook] Rejected push that failed verification");
		return new Response("Forbidden", { status: 403 });
	}
	try {
		const body: PubSubPush = await req.json();
		const decoded = Buffer.from(body.message.data, "base64").toString(
			"utf-8",
		);
		const notification: GmailNotification = JSON.parse(decoded);

		logger.info("Gmail push received", {
			email: notification.emailAddress,
			historyId: notification.historyId,
		});

		const mailbox = await getMailboxByEmail(notification.emailAddress);
		if (!mailbox || mailbox.provider !== "GOOGLE") {
			logger.info("Ignoring push for unknown mailbox", {
				email: notification.emailAddress,
			});
			return new Response("OK", { status: 200 });
		}

		// Tell open inbox screens straight away.
		notifyMailboxClients(mailbox.id);

		syncGmailHistory({
			id: mailbox.id,
			accountId: mailbox.accountId,
			email: mailbox.email,
			userId: mailbox.userId,
			lastHistoryId: mailbox.lastHistoryId,
		}).catch((error) => {
			// The poller picks up the same history range on its next tick.
			logger.error("Gmail push sync failed", {
				mailboxId: mailbox.id,
				error: error instanceof Error ? error.message : String(error),
			});
		});

		return new Response("OK", { status: 200 });
	} catch (error) {
		logger.error("Gmail webhook error", {
			error: error instanceof Error ? error.message : String(error),
		});
		// 200 stops Pub/Sub retrying a malformed message forever.
		return new Response("OK", { status: 200 });
	}
}
