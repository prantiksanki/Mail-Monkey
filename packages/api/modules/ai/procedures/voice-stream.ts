import { ORPCError } from "@orpc/server";
import {
	getCurrentVoiceMinutesUsed,
	incrementVoiceSecondsUsed,
} from "@repo/database";
import { logger } from "@repo/logs";
import {
	canUseVoiceAgent,
	getPlanLimits,
} from "@repo/payments/lib/plan-limits";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure, publicProcedure } from "../../../orpc/procedures";
import { resolveUserPlan } from "../../payments/lib/resolve-plan";
import {
	signVoiceTicket,
	VOICE_STREAM_MAX_SECONDS,
	VOICE_TICKET_TTL_MS,
	verifyVoiceTicket,
	verifyVoiceUsage,
} from "../lib/voice-ticket";

/**
 * A one-use ticket for live speech-to-text: the app opens
 * wss://<host>/voice-stream?ticket=… on the voice relay, which streams the
 * microphone to Sarvam's realtime API. Same plan check as transcribeVoice.
 */
export const voiceStreamTicket = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/voice-stream/ticket",
		tags: ["AI"],
		summary: "Ticket for live speech-to-text",
	})
	.handler(async ({ context }) => {
		if (!process.env.SARVAM_API_KEY) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "Live speech-to-text isn't configured on this server.",
			});
		}
		const planId = await resolveUserPlan(context.user.id);
		const minutesUsed = await getCurrentVoiceMinutesUsed(context.user.id);
		if (!canUseVoiceAgent(planId, minutesUsed)) {
			throw new ORPCError("FORBIDDEN", {
				message:
					"You've used all your voice minutes for this month. Upgrade or wait for your next billing cycle.",
			});
		}
		const limitMinutes = getPlanLimits(planId)?.voiceAgentMinutes ?? 0;
		const remaining = Math.max(0, (limitMinutes - minutesUsed) * 60);
		const maxSeconds = Math.min(VOICE_STREAM_MAX_SECONDS, remaining);
		return {
			ticket: signVoiceTicket(context.user.id, maxSeconds),
			expiresInMs: VOICE_TICKET_TTL_MS,
			maxSeconds: Math.floor(maxSeconds),
		};
	});

// Usage reports already counted (per server process; the relay sends one
// report per ticket and only it holds the signing key).
const reported = new Map<string, number>();

/**
 * Called by the voice relay (not by users) when a stream ends, with the
 * audio seconds Sarvam billed. Signed with the shared secret.
 */
export const voiceStreamUsage = publicProcedure
	.route({
		method: "POST",
		path: "/ai/voice-stream/usage",
		tags: ["AI"],
		summary: "Record live speech-to-text usage (voice relay only)",
	})
	.input(
		z.object({
			ticket: z.string().min(10).max(2048),
			seconds: z.number().min(0).max(3600),
			signature: z.string().min(10).max(200),
		}),
	)
	.handler(async ({ input }) => {
		if (!verifyVoiceUsage(input.ticket, input.seconds, input.signature)) {
			throw new ORPCError("UNAUTHORIZED", { message: "Bad signature" });
		}
		// Reports can arrive a little after the ticket's own expiry.
		const ticket = verifyVoiceTicket(
			input.ticket,
			Date.now(),
			undefined,
			60 * 60 * 1000,
		);
		if (!ticket) {
			throw new ORPCError("UNAUTHORIZED", { message: "Bad ticket" });
		}
		const now = Date.now();
		for (const [nonce, at] of reported) {
			if (now - at > 2 * 60 * 60 * 1000) {
				reported.delete(nonce);
			}
		}
		if (reported.has(ticket.n)) {
			return { recorded: false };
		}
		reported.set(ticket.n, now);
		await incrementVoiceSecondsUsed(ticket.u, input.seconds);
		logger.info("[voice-stream] usage recorded", {
			userId: ticket.u,
			seconds: input.seconds,
		});
		return { recorded: true };
	});
