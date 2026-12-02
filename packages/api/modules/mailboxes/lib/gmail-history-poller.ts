import { db } from "@repo/database";
import { logger } from "@repo/logs";
import { syncGmailHistory } from "./gmail-history-sync";

const POLL_INTERVAL_MS = 2 * 60 * 1000; // every 2 minutes
const AUTH_FAILURE_PAUSE_MS = 30 * 60 * 1000;

/** Mailboxes skipped until a time, after their Google connection failed. */
const pausedUntil = new Map<string, number>();

declare global {
	var __gmailHistoryPoller: NodeJS.Timeout | undefined;
}

/**
 * Keeps Gmail mailboxes without push notifications (no `watch`) in sync:
 * new mail, read/unread changes made in Gmail, blocked senders and rules.
 * Mailboxes with an active watch are left to the Pub/Sub webhook.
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
				where: { provider: "GOOGLE", watchEnabled: false },
				select: {
					id: true,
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
