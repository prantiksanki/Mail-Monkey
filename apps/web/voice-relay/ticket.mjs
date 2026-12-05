// Verifies voice tickets issued by packages/api/modules/ai/lib/voice-ticket.ts
// (same format and key derivation — keep the two in step) and signs the
// relay's usage reports. Plain JS so the relay runs without a build step.
import { createHmac, timingSafeEqual } from "node:crypto";

function mac(purpose, data, secret) {
	return createHmac("sha256", `mailmonkey-voice:${purpose}:${secret}`)
		.update(data)
		.digest("base64url");
}

function sameMac(a, b) {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * @param {string} ticket
 * @param {string} secret
 * @param {number} [now]
 * @returns {{u: string, exp: number, n: string, max: number} | null}
 */
export function verifyVoiceTicket(ticket, secret, now = Date.now()) {
	if (typeof ticket !== "string" || ticket.length > 2048) {
		return null;
	}
	const [body, sig, extra] = ticket.split(".");
	if (!body || !sig || extra !== undefined) {
		return null;
	}
	if (!sameMac(sig, mac("ticket", body, secret))) {
		return null;
	}
	try {
		const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
		if (
			typeof p?.u !== "string" ||
			typeof p.exp !== "number" ||
			typeof p.n !== "string" ||
			typeof p.max !== "number" ||
			p.exp < now
		) {
			return null;
		}
		return p;
	} catch {
		return null;
	}
}

/** @param {string} ticket @param {number} seconds @param {string} secret */
export function signVoiceUsage(ticket, seconds, secret) {
	return mac("usage", `${ticket}|${seconds}`, secret);
}
