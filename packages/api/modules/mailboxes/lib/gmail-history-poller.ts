import { db } from "@repo/database";
import { logger } from "@repo/logs";
import { syncGmailHistory } from "./gmail-history-sync";

// Every minute: this is also how new-mail push notifications are detected.
const POLL_INTERVAL_MS = 60 * 1000;
const AUTH_FAILURE_PAUSE_MS = 30 * 60 * 1000;

const WATCHED_POLL_INTERVAL_MS =
	Math.max(1, Number(process.env.GMAIL_WATCHED_POLL_MINUTES) || 1) * 60_000;
const lastPolled = new Map<string, number>();

/** Mailboxes skipped until a time, after their Google connection failed. */
const pausedUntil = new Map<string, number>();

declare global {
	var __gmailHistoryPoller: NodeJS.Timeout | undefined;
}

/**
 * Keeps every Gmail mailbox in sync: new mail (and new-mail push
 * notifications), read/unread changes made in Gmail, blocked senders and
 * rules.
 *
 * In-process like the sibling pollers; guarded via globalThis so dev
 * hot-reload doesn't stack intervals.
 */
export function startGmailHistoryPoller() {
	// `next build` imports the API while collecting page data; a build must
	// never sync real mailboxes (it may run with production credentials).
	if (
		globalThis.__gmailHistoryPoller ||
		process.env.NEXT_PHASE === "phase-production-build"
	) {
		return;
	}

	let running = false;
	const tick = async () => {
		if (running) {
			return;
		}
		running = true;
		try {
			const mailboxes = await db.mailbox.findMany({
				// Also mailboxes with Pub/Sub watch, as a fallback for missed
				// pushes. Overlap is safe (history claims, rule logs, push log).
				where: { provider: "GOOGLE" },
				select: {
					id: true,
					watchEnabled: true,
					accountId: true,
					email: true,
					userId: true,
					lastHistoryId: true,
				},
			});
			const now = Date.now();
			for (const mailbox of mailboxes) {
				if ((pausedUntil.get(mailbox.id) ?? 0) > now) {
					continue;
				}
				// With Gmail push working, watched mailboxes need polling only
				// as a safety net (GMAIL_WATCHED_POLL_MINUTES, default 1).
				if (
					mailbox.watchEnabled &&
					now - (lastPolled.get(mailbox.id) ?? 0) <
						WATCHED_POLL_INTERVAL_MS - 5_000
				) {
					continue;
				}
				lastPolled.set(mailbox.id, now);
				try {
					await syncGmailHistory(mailbox);
					pausedUntil.delete(mailbox.id);
				} catch (error) {
					const message =
						error instanceof Error ? error.message : String(error);
					// A revoked/expired Google connection won't fix itself between
					// ticks; back off instead of hitting Google every 2 minutes.
					if (
						/reconnect|authoriz|expired|invalid_grant/i.test(
							message,
						)
					) {
						pausedUntil.set(
							mailbox.id,
							now + AUTH_FAILURE_PAUSE_MS,
						);
					}
					logger.warn("[gmail-history-poller] Mailbox sync failed", {
						mailboxId: mailbox.id,
						error: message,
					});
				}
			}
		} catch (error) {
			logger.error("[gmail-history-poller] Tick failed", {
				error: error instanceof Error ? error.message : String(error),
			});
		} finally {
			running = false;
		}
	};

	globalThis.__gmailHistoryPoller = setInterval(() => {
		void tick();
	}, POLL_INTERVAL_MS);
	void tick();
}
