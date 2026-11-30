import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";
import { verifyMailboxOwnership } from "../../mailboxes/lib/ownership";
import { summarizeEmails } from "../lib/email-summarization-service";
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
			instruction: z
				.string()
				.trim()
				.min(1, "Tell the AI what to say")
				.max(1000),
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
