import { describe, expect, it } from "vitest";

import {
	EVENT_COLORS,
	eventColor,
	toCreateInput,
	toDateKey,
	toGridEvents,
} from "./calendar-grid";

const event = {
	id: "1",
	summary: "Offsite",
	location: null,
	isAllDay: true,
	start: "2026-11-10",
	end: "2026-11-11",
};

describe("toGridEvents", () => {
	it("keeps an all-day event on its own date", () => {
		const entries = toGridEvents([event]);
		expect(entries.map((e) => toDateKey(e.date))).toEqual(["2026-11-10"]);
		expect(entries[0]?.time).toBeUndefined();
	});

	it("shows a multi-day event on every day, excluding the end date", () => {
		const entries = toGridEvents([{ ...event, end: "2026-11-13" }]);
		expect(entries.map((e) => toDateKey(e.date))).toEqual([
			"2026-11-10",
			"2026-11-11",
			"2026-11-12",
		]);
	});

	it("does not spill an event ending at midnight into the next day", () => {
		const entries = toGridEvents([
			{
				...event,
				isAllDay: false,
				start: new Date(2026, 10, 10, 22).toISOString(),
				end: new Date(2026, 10, 11, 0).toISOString(),
			},
		]);
		expect(entries).toHaveLength(1);
		expect(entries[0]?.time).toBe("22:00");
	});

	it("skips events without a start and untitled ones get a name", () => {
		expect(toGridEvents([{ ...event, start: null }])).toEqual([]);
		expect(toGridEvents([{ ...event, summary: null }])[0]?.title).toBe(
			"Untitled event",
		);
	});
});

describe("toCreateInput", () => {
	const date = new Date(2026, 10, 30);

	it("creates an all-day event when no time is given", () => {
		expect(toCreateInput("m", { title: "Holiday", date })).toEqual({
			mailboxId: "m",
			summary: "Holiday",
			allDay: true,
			startDate: "2026-11-30",
			endDate: "2026-12-01",
		});
	});

	it("creates a timed event with the chosen length", () => {
		const input = toCreateInput("m", {
			title: "Call",
			date,
			time: "09:30",
			durationMinutes: 45,
		});
		expect(input).toMatchObject({
			startIso: new Date(2026, 10, 30, 9, 30).toISOString(),
			endIso: new Date(2026, 10, 30, 10, 15).toISOString(),
		});
		expect("allDay" in input).toBe(false);
	});
});

describe("eventColor", () => {
	it("gives the same title the same colour from the palette", () => {
		expect(eventColor("Standup")).toBe(eventColor("Standup"));
		expect(EVENT_COLORS).toContain(eventColor(""));
	});
});
