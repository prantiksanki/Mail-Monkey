import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Short-lived tickets that let the mobile app open a live speech-to-text
 * stream on the voice relay (apps/web/voice-relay) without sending its
 * session token over the WebSocket. Signed with a key derived from
 * BETTER_AUTH_SECRET, which the relay shares through the server's .env.
 *
 * Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256).
 * apps/web/voice-relay/ticket.mjs verifies the same format — keep in step.
 */

export const VOICE_TICKET_TTL_MS = 60_000;
/** Longest single listening session, in seconds. */
export const VOICE_STREAM_MAX_SECONDS = 180;

export interface VoiceTicket {
	/** User id. */
	u: string;
	/** Expiry, epoch ms. */
	exp: number;
	/** Nonce: a ticket opens one stream only. */
	n: string;
	/** Most audio seconds this session may stream (plan quota). */
	max: number;
}

function authSecret(): string {
	const secret = process.env.BETTER_AUTH_SECRET;
	if (!secret) {
		throw new Error("BETTER_AUTH_SECRET is not configured");
	}
	return secret;
}

function mac(purpose: string, data: string, secret: string): string {
	return createHmac("sha256", `mailmonkey-voice:${purpose}:${secret}`)
		.update(data)
		.digest("base64url");
}

function sameMac(a: string, b: string): boolean {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
}

export function signVoiceTicket(
	userId: string,
	maxSeconds: number,
	now = Date.now(),
	secret = authSecret(),
): string {
	const payload: VoiceTicket = {
		u: userId,
		exp: now + VOICE_TICKET_TTL_MS,
		n: randomBytes(12).toString("base64url"),
		max: Math.max(0, Math.floor(maxSeconds)),
	};
	const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
	return `${body}.${mac("ticket", body, secret)}`;
}

/**
 * Checks the signature (and expiry unless `graceMs` extends it). Returns the
 * payload, or null for anything forged, malformed or expired.
 */
export function verifyVoiceTicket(
	ticket: string,
	now = Date.now(),
	secret = authSecret(),
	graceMs = 0,
): VoiceTicket | null {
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
			p.exp + graceMs < now
		) {
			return null;
		}
		return p as VoiceTicket;
	} catch {
		return null;
	}
}

/** Signature the relay puts on its usage report for a ticket's session. */
export function signVoiceUsage(
	ticket: string,
	seconds: number,
	secret = authSecret(),
): string {
	return mac("usage", `${ticket}|${seconds}`, secret);
}

export function verifyVoiceUsage(
	ticket: string,
	seconds: number,
	signature: string,
	secret = authSecret(),
): boolean {
	return sameMac(signature, signVoiceUsage(ticket, seconds, secret));
}
