import { describe, expect, it } from "vitest";
// The relay's plain-JS verifier must accept exactly what the API signs.
import {
	signVoiceUsage as relaySignUsage,
	verifyVoiceTicket as relayVerify,
} from "../../../../../apps/web/voice-relay/ticket.mjs";
import {
	signVoiceTicket,
	VOICE_TICKET_TTL_MS,
	verifyVoiceTicket,
	verifyVoiceUsage,
} from "./voice-ticket";

const SECRET = "test-secret-123";
const NOW = 1_800_000_000_000;

describe("voice tickets", () => {
	it("round-trips between the API and the relay", () => {
		const t = signVoiceTicket("user_1", 120.7, NOW, SECRET);
		const api = verifyVoiceTicket(t, NOW, SECRET);
		const relay = relayVerify(t, SECRET, NOW);
		expect(api).toMatchObject({ u: "user_1", max: 120 });
		expect(relay).toEqual(api);
	});

	it("rejects expired, forged and tampered tickets", () => {
		const t = signVoiceTicket("user_1", 60, NOW, SECRET);
		const later = NOW + VOICE_TICKET_TTL_MS + 1;
		expect(verifyVoiceTicket(t, later, SECRET)).toBeNull();
		expect(relayVerify(t, SECRET, later)).toBeNull();
		expect(relayVerify(t, "other-secret", NOW)).toBeNull();
		const [body, sig] = t.split(".");
		const evil = Buffer.from(
			JSON.stringify({ u: "admin", exp: NOW + 1e9, n: "x", max: 9999 }),
		).toString("base64url");
		expect(relayVerify(`${evil}.${sig}`, SECRET, NOW)).toBeNull();
		expect(relayVerify(`${body}.${sig}.extra`, SECRET, NOW)).toBeNull();
		expect(relayVerify("garbage", SECRET, NOW)).toBeNull();
	});

	it("accepts late usage reports only within the grace period", () => {
		const t = signVoiceTicket("user_1", 60, NOW, SECRET);
		const later = NOW + VOICE_TICKET_TTL_MS + 5 * 60_000;
		expect(verifyVoiceTicket(t, later, SECRET, 60 * 60_000)).not.toBeNull();
		expect(verifyVoiceTicket(t, later, SECRET, 0)).toBeNull();
	});

	it("verifies the relay's usage signature", () => {
		const t = signVoiceTicket("user_1", 60, NOW, SECRET);
		const sig = relaySignUsage(t, 12.4, SECRET);
		expect(verifyVoiceUsage(t, 12.4, sig, SECRET)).toBe(true);
		expect(verifyVoiceUsage(t, 99, sig, SECRET)).toBe(false);
		expect(verifyVoiceUsage(t, 12.4, sig, "other")).toBe(false);
	});
});
