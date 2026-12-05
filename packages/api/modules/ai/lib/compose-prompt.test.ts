import { describe, expect, it } from "vitest";
import {
	buildComposeEmailPrompt,
	COMPOSE_EMAIL_SYSTEM_PROMPT,
} from "./email-tone.prompt";

describe("compose email prompt", () => {
	it("passes the instruction, tone and recipient as data", () => {
		const prompt = buildComposeEmailPrompt({
			tone: "formal",
			instruction: "Ask for the project report by Friday",
			to: "sanyam@x.com",
			userName: "Aman",
		});
		expect(prompt).toContain("Formal");
		expect(prompt).toContain(
			"<instruction>\nAsk for the project report by Friday\n</instruction>",
		);
		expect(prompt).toContain("sanyam@x.com");
		expect(prompt).toContain("(none)");
		expect(COMPOSE_EMAIL_SYSTEM_PROMPT).toMatch(/Do NOT invent facts/);
	});

	it("includes an existing draft to improve", () => {
		const prompt = buildComposeEmailPrompt({
			tone: "friendly",
			instruction: "make it warmer",
			currentSubject: "Report",
			currentBody: "Send the report.",
		});
		expect(prompt).toContain("Subject: Report\nSend the report.");
	});
});
