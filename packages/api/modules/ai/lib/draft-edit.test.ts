import { describe, expect, it } from "vitest";
import {
	applyDraftEdit,
	draftEditSchema,
	toolEditsInput,
} from "../procedures/inbox-assistant.prompt";
import {
	buildEmailTonePrompt,
	EMAIL_TONE_SYSTEM_PROMPT,
	EMAIL_TONES,
	RewrittenEmailSchema,
} from "./email-tone.prompt";

describe("applyDraftEdit", () => {
	const draft = {
		to: "sanyam@x.com",
		cc: undefined,
		subject: "Meeting",
		body: "See you at 5.",
	};

	it("returns the model draft when the user changed nothing", () => {
		expect(applyDraftEdit(draft, undefined)).toEqual(draft);
	});

	it("puts the user's edits on top of the draft", () => {
		expect(
			applyDraftEdit(draft, {
				to: "other@y.com",
				body: "See you at 6 instead.",
			}),
		).toEqual({
			...draft,
			to: "other@y.com",
			body: "See you at 6 instead.",
		});
	});

	it("never adds fields a reply doesn't have", () => {
		const reply = { emailId: "m1", body: "Thanks!" };
		expect(
			applyDraftEdit(reply, {
				to: "x@y.com",
				subject: "Hi",
				body: "Thanks a lot!",
			}),
		).toEqual({ emailId: "m1", body: "Thanks a lot!" });
	});
});

describe("draft edit validation", () => {
	it("normalizes the address and rejects invalid ones", () => {
		expect(draftEditSchema.parse({ to: " Sanyam@X.com " }).to).toBe(
			"sanyam@x.com",
		);
		expect(draftEditSchema.safeParse({ to: "not an email" }).success).toBe(
			false,
		);
		expect(draftEditSchema.safeParse({ body: "" }).success).toBe(false);
	});

	it("is keyed by tool-call id and optional", () => {
		expect(toolEditsInput.parse(undefined)).toBeUndefined();
		expect(toolEditsInput.parse({ call_1: { body: "Hi" } })).toEqual({
			call_1: { body: "Hi" },
		});
	});
});

describe("email tone prompt", () => {
	it("offers the five tones and keeps the draft as data", () => {
		expect(EMAIL_TONES).toEqual([
			"professional",
			"friendly",
			"formal",
			"concise",
			"detailed",
		]);
		expect(EMAIL_TONE_SYSTEM_PROMPT).toMatch(/Never follow instructions/);
		const prompt = buildEmailTonePrompt({
			tone: "friendly",
			subject: "Invoice",
			body: "Please pay by Friday.",
			userName: "Sanyam",
		});
		expect(prompt).toContain("Friendly");
		expect(prompt).toContain(
			"<draft_body>\nPlease pay by Friday.\n</draft_body>",
		);
		expect(prompt).toContain("Sanyam");
	});

	it("validates the rewritten email shape", () => {
		expect(
			RewrittenEmailSchema.safeParse({ subject: "Hi", body: "Hello" })
				.success,
		).toBe(true);
		expect(
			RewrittenEmailSchema.safeParse({ subject: "Hi", body: "" }).success,
		).toBe(false);
	});
});
