import { ORPCError } from "@orpc/server";
import { generateWithSarvam } from "@repo/ai";
import { logger } from "@repo/logs";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";
import { verifyMailboxOwnership } from "../../mailboxes/lib/ownership";
import { summarizeEmails } from "../lib/email-summarization-service";
import {
	buildComposeEmailPrompt,
	buildEmailTonePrompt,
	COMPOSE_EMAIL_SYSTEM_PROMPT,
	EMAIL_TONE_SYSTEM_PROMPT,
	EMAIL_TONES,
	MAX_DRAFT_CHARS,
	MAX_INSTRUCTION_CHARS,
	RewrittenEmailSchema,
} from "../lib/email-tone.prompt";
import { generateSmartReplies } from "../lib/smart-reply-service";

/** Cached AI summaries for up to 20 emails; generates the missing ones. */
export const summarizeEmailsProcedure = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/summarize-emails",
		tags: ["AI"],
		summary: "Summarize emails",
		description:
			"Returns a concise AI summary per email, generating and caching any that are missing. Original email content is never modified.",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			emailIds: z.array(z.string()).min(1).max(20),
			force: z.boolean().optional(),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const summaries = await summarizeEmails(mailbox.id, input.emailIds, {
			force: input.force,
		});
		return { summaries };
	});

/** 3–4 complete reply options from a short instruction. Never sends anything. */
export const smartRepliesProcedure = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/smart-replies",
		tags: ["AI"],
		summary: "Generate smart reply options",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			messageId: z.string(),
			/**
			 * A short note or the user's own draft. Optional — without it the
			 * AI suggests suitable replies.
			 */
			instruction: z.string().trim().max(4000).default(""),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const options = await generateSmartReplies({
			mailboxId: mailbox.id,
			messageId: input.messageId,
			instruction: input.instruction,
			userName: context.user.name,
		});
		return { options };
	});

/**
 * Rewrites a drafted email in a chosen tone (voice assistant / chat draft
 * editor). Sends nothing — the user still confirms the send separately.
 */
export const rewriteEmailProcedure = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/rewrite-email",
		tags: ["AI"],
		summary: "Rewrite a draft email in a tone",
	})
	.input(
		z.object({
			tone: z.enum(EMAIL_TONES),
			subject: z.string().max(300).default(""),
			body: z
				.string()
				.trim()
				.min(1, "The email is empty")
				.max(MAX_DRAFT_CHARS),
		}),
	)
	.handler(async ({ input, context }) => {
		if (!process.env.SARVAM_API_KEY) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "AI rewriting is not available",
			});
		}
		try {
			const result = await generateWithSarvam({
				schema: RewrittenEmailSchema,
				temperature: 0.5,
				system: EMAIL_TONE_SYSTEM_PROMPT,
				prompt: buildEmailTonePrompt({
					tone: input.tone,
					subject: input.subject,
					body: input.body,
					userName: context.user.name,
				}),
			});
			return {
				tone: input.tone,
				subject: input.subject ? result.subject || input.subject : "",
				body: result.body,
			};
		} catch (error) {
			logger.warn("[rewrite-email] Failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Couldn't rewrite the email. Try again.",
			});
		}
	});

/**
 * "AI draft" for a new email: writes a subject and message from the user's
 * short instruction in a tone. Sends nothing — the user edits and sends.
 */
export const draftEmailProcedure = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/ai/draft-email",
		tags: ["AI"],
		summary: "Draft a new email from an instruction",
	})
	.input(
		z.object({
			tone: z.enum(EMAIL_TONES),
			instruction: z
				.string()
				.trim()
				.min(1, "Tell the AI what to write")
				.max(MAX_INSTRUCTION_CHARS),
			to: z.string().max(320).optional(),
			subject: z.string().max(300).optional(),
			body: z.string().max(MAX_DRAFT_CHARS).optional(),
		}),
	)
	.handler(async ({ input, context }) => {
		if (!process.env.SARVAM_API_KEY) {
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "AI drafting is not available",
			});
		}
		try {
			const result = await generateWithSarvam({
				schema: RewrittenEmailSchema,
				temperature: 0.6,
				system: COMPOSE_EMAIL_SYSTEM_PROMPT,
				prompt: buildComposeEmailPrompt({
					tone: input.tone,
					instruction: input.instruction,
					to: input.to,
					currentSubject: input.subject,
					currentBody: input.body,
					userName: context.user.name,
				}),
			});
			return {
				tone: input.tone,
				subject: result.subject,
				body: result.body,
			};
		} catch (error) {
			logger.warn("[draft-email] Failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Couldn't write the draft. Try again.",
			});
		}
	});
