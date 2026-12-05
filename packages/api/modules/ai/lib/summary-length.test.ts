import { describe, expect, it } from "vitest";
import {
	clampSummary,
	isFreshSummary,
	MAX_SUMMARY_CHARS,
	SUMMARY_SYSTEM_PROMPT,
} from "./email-summary.prompt";
import { buildSmartReplyPrompt } from "./smart-reply.prompt";

describe("short summaries", () => {
	it("asks for one short sentence", () => {
		expect(SUMMARY_SYSTEM_PROMPT).toMatch(/ONE short sentence/);
	});

	it("treats stored summaries longer than the limit as stale", () => {
		expect(
			isFreshSummary("Render warns your free hours are nearly used up."),
		).toBe(true);
		expect(isFreshSummary("x".repeat(MAX_SUMMARY_CHARS + 1))).toBe(false);
		expect(isFreshSummary(null)).toBe(false);
	});

	it("clamps long text at a word boundary", () => {
		const long =
			"Render notifies that the workspace has used 675 of its 750 free instance hours this month, which will suspend the free web services for the rest of the month unless upgraded.";
		const out = clampSummary(long);
		expect(out.length).toBeLessThanOrEqual(MAX_SUMMARY_CHARS);
		expect(out.endsWith("…")).toBe(true);
		expect(out).not.toMatch(/\s…$/);
		expect(clampSummary("  Short   one. ")).toBe("Short one.");
	});
});

describe("smart replies without an instruction", () => {
	it("asks for suitable replies instead of an empty instruction", () => {
		const prompt = buildSmartReplyPrompt({
			from: "Render",
			subject: "Usage limit",
			text: "You have used 675 of 750 hours.",
			instruction: "",
		});
		expect(prompt).toContain(
			"(none — suggest suitable replies to this email)",
		);
	});
});
