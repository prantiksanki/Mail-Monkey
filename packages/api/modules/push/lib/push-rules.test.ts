import { describe, expect, it } from "vitest";
import {
	PUSH_MAX_AGE_MS,
	pushContent,
	senderDisplayName,
	shouldPush,
} from "./push-rules";

const now = Date.parse("2026-12-04T12:00:00Z");
const ctx = {
	mailboxEmail: "me@x.com",
	blocked: new Set(["spam@bad.com"]),
	now,
};
const email = (over: Partial<Parameters<typeof shouldPush>[0]> = {}) => ({
	id: "m1",
	fromEmail: "no-reply@render.com",
	labelIds: ["INBOX", "UNREAD"],
	date: new Date(now - 60_000),
	...over,
});

describe("shouldPush", () => {
	it("notifies new unread inbox mail from others", () => {
		expect(shouldPush(email(), ctx)).toBe(true);
	});

	it("skips sent, drafts, spam, trash, archived and already-read mail", () => {
		expect(
			shouldPush(email({ labelIds: ["SENT", "INBOX", "UNREAD"] }), ctx),
		).toBe(false);
		expect(shouldPush(email({ labelIds: ["DRAFT", "UNREAD"] }), ctx)).toBe(
			false,
		);
		expect(shouldPush(email({ labelIds: ["SPAM", "UNREAD"] }), ctx)).toBe(
			false,
		);
		expect(
			shouldPush(email({ labelIds: ["TRASH", "INBOX", "UNREAD"] }), ctx),
		).toBe(false);
		expect(shouldPush(email({ labelIds: ["UNREAD"] }), ctx)).toBe(false);
		expect(shouldPush(email({ labelIds: ["INBOX"] }), ctx)).toBe(false);
	});

	it("skips own messages, blocked senders and old (backfilled) mail", () => {
		expect(shouldPush(email({ fromEmail: "Me@X.com" }), ctx)).toBe(false);
		expect(shouldPush(email({ fromEmail: "spam@bad.com" }), ctx)).toBe(
			false,
		);
		expect(
			shouldPush(
				email({ date: new Date(now - PUSH_MAX_AGE_MS - 1) }),
				ctx,
			),
		).toBe(false);
	});
});

describe("notification content", () => {
	it("prefers the user's custom name", () => {
		expect(
			senderDisplayName({
				senderCustomName: "Render Alerts",
				orgName: "Render",
				from: "Render <no-reply@render.com>",
				fromEmail: "no-reply@render.com",
			}),
		).toBe("Render Alerts");
		expect(
			senderDisplayName({
				from: '"Render" <no-reply@render.com>',
				fromEmail: "no-reply@render.com",
			}),
		).toBe("Render");
	});

	it("titles with the sender and shows subject plus a short preview", () => {
		const c = pushContent({
			senderName: "Render",
			subject:
				"Security notice for services using Ghostscript or ImageMagick",
			preview: "A critical vulnerability affects…",
		});
		expect(c.title).toBe("New email from Render");
		expect(c.body).toBe(
			"Security notice for services using Ghostscript or ImageMagick\nA critical vulnerability affects…",
		);
		expect(
			pushContent({ senderName: "X", subject: "", preview: "" }).body,
		).toBe("(no subject)");
	});
});
