import { ORPCError } from "@orpc/server";
import { SARVAM_TTS_MAX_CHARS, synthesizeWithSarvam } from "@repo/ai";
import { logger } from "@repo/logs";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";

/**
 * Reads the assistant's reply aloud with Sarvam text-to-speech (natural
 * Indian voices). Returns WAV audio as base64; the API key never leaves the
 * server. Clients fall back to the device's own voice if this fails.
 */
export const speakText = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/speak",
		tags: ["AI"],
		summary: "Convert text to speech",
	})
	.input(
		z.object({
			text: z.string().trim().min(1).max(SARVAM_TTS_MAX_CHARS),
			/** Defaults to Hindi for Devanagari text, Indian English otherwise. */
			language: z.enum(["hi-IN", "en-IN"]).optional(),
		}),
	)
	.handler(async ({ input }) => {
		if (!process.env.SARVAM_API_KEY) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Speech is not available",
			});
		}
		try {
			const { audioBase64, mediaType } = await synthesizeWithSarvam({
				text: input.text,
				languageCode: input.language,
			});
			return { audio: audioBase64, mediaType };
		} catch (error) {
			logger.warn("[speak] Sarvam text-to-speech failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Couldn't generate speech",
			});
		}
	});
