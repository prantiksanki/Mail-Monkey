import { claimCalendarReminder, db } from "@repo/database";
import { logger } from "@repo/logs";
import {
	type CalendarEvent,
	listUpcomingEvents,
} from "../../mailboxes/lib/calendar-client";
import { isPushConfigured } from "./fcm";
import { decidePush } from "./preferences";
import { reminderTime } from "./reminder-time";
import { loadNotificationPrefs, sendToUser } from "./send-to-user";

const POLL_INTERVAL_MS = 2 * 60 * 1000;
const LOOKAHEAD_MS = 3 * 60 * 60 * 1000;
declare global {
	var __calendarReminderPoller: NodeJS.Timeout | undefined;
}

function timeLabel(iso: string, timeZone: string) {
	try {
		return new Intl.DateTimeFormat("en-IN", {
			timeZone,
			hour: "numeric",
			minute: "2-digit",
		}).format(new Date(iso));
	} catch {
		return new Date(iso).toISOString().slice(11, 16);
	}
}

/** One pass: send every reminder that is due and not yet sent. */
export async function sendDueCalendarReminders(now = new Date()) {
	// Only users with a switched-on phone — no calendar reads for anyone else.
	const mailboxes = await db.mailbox.findMany({
		where: {
			provider: "GOOGLE",
			user: { pushDevices: { some: { enabled: true } } },
		},
		select: { id: true, accountId: true, userId: true },
	});
	for (const mailbox of mailboxes) {
		const prefs = await loadNotificationPrefs(mailbox.userId);
		if (!decidePush(prefs, "calendar", now).send) {
			continue;
		}
		let events: CalendarEvent[];
		try {
			events = await listUpcomingEvents(mailbox.accountId, {
				timeMin: now.toISOString(),
				timeMax: new Date(now.getTime() + LOOKAHEAD_MS).toISOString(),
				maxResults: 25,
			});
		} catch {
			continue; // No calendar access for this mailbox.
		}
		for (const event of events) {
			const remindAt = reminderTime(event, now);
			if (!remindAt || remindAt > now || !event.start) {
				continue;
			}
			if (
				!(await claimCalendarReminder(mailbox.id, event.id, remindAt))
			) {
				continue; // Already reminded.
			}
			const decision = decidePush(prefs, "calendar", now);
			await sendToUser(mailbox.userId, {
				title: event.summary || "Upcoming event",
				body: `Starts at ${timeLabel(event.start, prefs.timeZone)}${
					event.location ? ` · ${event.location}` : ""
				}`,
				data: {
					type: "calendar",
					mailboxId: mailbox.id,
					eventId: event.id,
				},
				tag: `event-${event.id}`,
				channelId: decision.channelId,
				silent: decision.silent,
			});
		}
	}
}

/** In-process poller, like the sibling pollers (skipped during builds). */
export function startCalendarReminderPoller() {
	if (
		globalThis.__calendarReminderPoller ||
		process.env.NEXT_PHASE === "phase-production-build"
	) {
		return;
	}
	let running = false;
	const tick = async () => {
		if (running || !isPushConfigured()) {
			return;
		}
		running = true;
		try {
			await sendDueCalendarReminders();
		} catch (error) {
			logger.warn("[calendar-reminders] tick failed", {
				error: error instanceof Error ? error.message : String(error),
			});
		} finally {
			running = false;
		}
	};
	globalThis.__calendarReminderPoller = setInterval(() => {
		void tick();
	}, POLL_INTERVAL_MS);
}
