import type { CalendarEvent } from "../../mailboxes/lib/calendar-client";

/** Used when an event has no reminder of its own. */
export const DEFAULT_REMINDER_MINUTES = 10;

/** When to remind about an event, or null (all-day / already started). Pure. */
export function reminderTime(event: CalendarEvent, now: Date): Date | null {
	if (event.isAllDay || !event.start) {
		return null;
	}
	const start = new Date(event.start);
	if (Number.isNaN(start.getTime()) || start <= now) {
		return null;
	}
	const minutes = event.reminderMinutes ?? DEFAULT_REMINDER_MINUTES;
	return new Date(start.getTime() - minutes * 60_000);
}
