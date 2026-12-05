import { describe, expect, it } from "vitest";
import {
	CHANNELS,
	DEFAULT_PREFS,
	decidePush,
	inQuietHours,
	previewContent,
} from "./preferences";

const at = (iso: string) => new Date(iso);
const email = { fromEmail: "news@shop.com", labelIds: ["INBOX", "UNREAD"] };

describe("decidePush", () => {
	it("notifies with sound and vibration by default", () => {
		expect(
			decidePush(
				DEFAULT_PREFS,
				"new_email",
				at("2026-12-05T10:00:00Z"),
				email,
			),
		).toEqual({
			send: true,
			silent: false,
			channelId: CHANNELS.soundVibrate,
		});
	});

	it("respects the master switch and per-type switches", () => {
		const now = at("2026-12-05T10:00:00Z");
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, enabled: false },
				"new_email",
				now,
				email,
			).send,
		).toBe(false);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, newEmail: false },
				"new_email",
				now,
				email,
			).send,
		).toBe(false);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, calendarReminders: false },
				"calendar",
				now,
			).send,
		).toBe(false);
		expect(decidePush(DEFAULT_PREFS, "rules", now).send).toBe(false); // off by default
	});

	it("filters important-only, muted senders and muted categories", () => {
		const now = at("2026-12-05T10:00:00Z");
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, importantOnly: true },
				"new_email",
				now,
				email,
			).send,
		).toBe(false);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, importantOnly: true },
				"new_email",
				now,
				{
					...email,
					labelIds: ["INBOX", "UNREAD", "IMPORTANT"],
				},
			).send,
		).toBe(true);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, mutedSenders: ["news@shop.com"] },
				"new_email",
				now,
				email,
			).send,
		).toBe(false);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, mutedCategories: ["category:PROMOTION"] },
				"new_email",
				now,
				{
					...email,
					category: "PROMOTION",
				},
			).send,
		).toBe(false);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, mutedCategories: ["label:LinkedIn"] },
				"new_email",
				now,
				{
					...email,
					labelNames: ["INBOX", "LinkedIn"],
				},
			).send,
		).toBe(false);
	});

	it("picks the channel from sound/vibration settings", () => {
		const now = at("2026-12-05T10:00:00Z");
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, vibration: false },
				"new_email",
				now,
				email,
			).channelId,
		).toBe(CHANNELS.sound);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, sound: false },
				"new_email",
				now,
				email,
			).channelId,
		).toBe(CHANNELS.vibrate);
		expect(
			decidePush(
				{ ...DEFAULT_PREFS, soundName: "none", vibration: false },
				"new_email",
				now,
				email,
			).channelId,
		).toBe(CHANNELS.silent);
	});
});

describe("quiet hours", () => {
	const prefs = {
		...DEFAULT_PREFS,
		quietHoursEnabled: true,
		quietStart: "22:00",
		quietEnd: "07:00",
		timeZone: "Asia/Kolkata",
	};

	it("crosses midnight in the user's timezone", () => {
		// 23:30 IST = 18:00 UTC; 06:59 IST = 01:29 UTC; 07:00 IST = 01:30 UTC.
		expect(inQuietHours(prefs, at("2026-12-05T18:00:00Z"))).toBe(true);
		expect(inQuietHours(prefs, at("2026-12-05T01:29:00Z"))).toBe(true);
		expect(inQuietHours(prefs, at("2026-12-05T01:30:00Z"))).toBe(false);
		expect(inQuietHours(prefs, at("2026-12-05T10:00:00Z"))).toBe(false);
	});

	it("still delivers, silently, during quiet hours", () => {
		const d = decidePush(
			prefs,
			"new_email",
			at("2026-12-05T18:00:00Z"),
			email,
		);
		expect(d).toEqual({
			send: true,
			silent: true,
			channelId: CHANNELS.silent,
		});
	});
});

describe("previewContent", () => {
	const c = {
		title: "New email from Render",
		body: "Notice\nPreview…",
		senderName: "Render",
		subject: "Notice",
	};
	it("hides content as configured", () => {
		expect(previewContent({ preview: "full" }, c)).toEqual({
			title: c.title,
			body: c.body,
		});
		expect(previewContent({ preview: "sender" }, c)).toEqual({
			title: c.title,
			body: "Notice",
		});
		expect(previewContent({ preview: "minimal" }, c).body).not.toContain(
			"Notice",
		);
	});
});
