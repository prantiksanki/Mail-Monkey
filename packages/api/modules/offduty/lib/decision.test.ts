import { describe, expect, it } from "vitest";
import {
	buildOffDutyReply,
	isOffDutyActive,
	type OffDutyConfig,
	offDutySkipReason,
} from "./decision";

const now = new Date("2026-12-10T10:00:00Z");
const config: OffDutyConfig = {
	enabled: true,
	subject: "Out of office",
	body: "I am away.",
	startsAt: null,
	endsAt: new Date("2026-12-20T00:00:00Z"),
	includeReturnDate: true,
	replyTo: "everyone",
	cooldownHours: 24,
	timeZone: "UTC",
	activatedAt: new Date("2026-12-10T08:00:00Z"),
};
const mail = (over: Partial<Parameters<typeof offDutySkipReason>[0]> = {}) => ({
	from: "Ann <ann@acme.com>",
	fromEmail: "ann@acme.com",
	subject: "Hello",
	date: new Date("2026-12-10T09:30:00Z"),
	labelIds: ["INBOX"],
	headers: {},
	...over,
});
const skip = (m = mail(), c = config, known = true) =>
	offDutySkipReason(m, "me@x.com", c, now, known);

describe("isOffDutyActive", () => {
	it("respects the switch and the window", () => {
		expect(isOffDutyActive(config, now)).toBe(true);
		expect(isOffDutyActive({ ...config, enabled: false }, now)).toBe(false);
		expect(
			isOffDutyActive({ ...config, endsAt: new Date("2026-12-09") }, now),
		).toBe(false);
		expect(
			isOffDutyActive(
				{ ...config, startsAt: new Date("2026-12-11") },
				now,
			),
		).toBe(false);
	});
});

describe("offDutySkipReason", () => {
	it("replies to a normal person", () => {
		expect(skip()).toBeNull();
	});
	it("never answers loops, machines or lists", () => {
		expect(skip(mail({ fromEmail: "me@x.com" }))).toBe("self");
		expect(
			skip(
				mail({ from: "<no-reply@a.com>", fromEmail: "no-reply@a.com" }),
			),
		).toBe("automated");
		expect(
			skip(mail({ headers: { "Auto-Submitted": "auto-replied" } })),
		).toBe("auto-reply");
		expect(skip(mail({ headers: { "List-Unsubscribe": "<x>" } }))).toBe(
			"bulk",
		);
		expect(skip(mail({ labelIds: ["CATEGORY_PROMOTIONS"] }))).toBe("bulk");
		expect(skip(mail({ subject: "Automatic reply: Hi" }))).toBe(
			"auto-reply",
		);
	});
	it("ignores mail from before it was switched on, or old mail", () => {
		expect(skip(mail({ date: new Date("2026-12-10T07:00:00Z") }))).toBe(
			"before-activation",
		);
		expect(skip(mail({ date: new Date("2026-12-01T07:00:00Z") }))).toBe(
			"old",
		);
	});
	it("can be limited to contacts", () => {
		const c = { ...config, replyTo: "contacts" as const };
		expect(skip(mail(), c, false)).toBe("not-a-contact");
		expect(skip(mail(), c, true)).toBeNull();
	});
});

describe("buildOffDutyReply", () => {
	it("adds the return date", () => {
		const r = buildOffDutyReply(config, "Re: Question");
		expect(r.subject).toBe("Automatic reply: Question");
		expect(r.body).toContain("I am away.");
		expect(r.body).toContain("20 December 2026");
	});
	it("falls back to a default message", () => {
		const r = buildOffDutyReply({ ...config, body: "", endsAt: null }, "");
		expect(r.body).toContain("out of the office");
	});
});
