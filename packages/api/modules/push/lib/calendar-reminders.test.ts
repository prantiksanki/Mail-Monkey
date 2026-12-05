import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDER_MINUTES, reminderTime } from "./reminder-time";

const now = new Date("2026-12-05T10:00:00Z");
const event = (over: object) => ({
	id: "e1",
	summary: "Standup",
	start: "2026-12-05T10:30:00Z",
	end: "2026-12-05T11:00:00Z",
	location: null,
	isAllDay: false,
	...over,
});

describe("reminderTime", () => {
	it("uses the event's own reminder or the default", () => {
		expect(
			reminderTime(event({ reminderMinutes: 30 }), now)?.toISOString(),
		).toBe("2026-12-05T10:00:00.000Z");
		expect(reminderTime(event({}), now)?.toISOString()).toBe(
			new Date(
				Date.parse("2026-12-05T10:30:00Z") -
					DEFAULT_REMINDER_MINUTES * 60_000,
			).toISOString(),
		);
	});

	it("skips all-day and already-started events", () => {
		expect(reminderTime(event({ isAllDay: true }), now)).toBeNull();
		expect(
			reminderTime(event({ start: "2026-12-05T09:59:00Z" }), now),
		).toBeNull();
	});
});
