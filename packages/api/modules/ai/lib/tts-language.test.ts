import { SARVAM_TTS_MAX_CHARS, ttsLanguageFor } from "@repo/ai";
import { describe, expect, it } from "vitest";

describe("ttsLanguageFor", () => {
	it("reads Devanagari as Hindi and everything else as Indian English", () => {
		expect(ttsLanguageFor("आपका ईमेल भेज दिया गया है।")).toBe("hi-IN");
		expect(ttsLanguageFor("Your email has been sent.")).toBe("en-IN");
		expect(ttsLanguageFor("Aapka email bhej diya gaya hai.")).toBe("en-IN");
		expect(ttsLanguageFor("Sent to Sanyam — धन्यवाद")).toBe("hi-IN");
	});

	it("respects Sarvam's per-request limit", () => {
		expect(SARVAM_TTS_MAX_CHARS).toBe(2500);
	});
});
