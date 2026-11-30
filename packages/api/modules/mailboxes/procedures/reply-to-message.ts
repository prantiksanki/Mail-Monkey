import { ORPCError } from "@orpc/server";
import { getEmailById } from "@repo/database";
import { logger } from "@repo/logs";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { getMailProvider } from "../lib/mail-provider";
import { verifyMailboxOwnership } from "../lib/ownership";

/**
 * EmailActionService — reply in the original provider thread.
 *
 * Fetches the original message from the provider (fresh Message-ID and
 * thread id) and replies through the provider's native reply path: Gmail
 * sends with the thread id and In-Reply-To/References, Outlook uses Graph's
 * reply endpoint, IMAP sets the threading headers. The client only calls this
 * after the user has selected and confirmed the reply text.
 */
export const replyToMessage = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/inbox/{messageId}/reply",
		tags: ["Mailboxes"],
		summary: "Reply to a message in its original thread",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			messageId: z.string(),
			body: z.string().trim().min(1, "Reply is empty").max(20000),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		// The message must belong to this mailbox — never reply on another account's mail.
		const stored = await getEmailById(mailbox.id, input.messageId);
		if (!stored) {
			throw new ORPCError("NOT_FOUND", { message: "Email not found" });
		}
		const provider = getMailProvider(mailbox.provider);
		try {
			const original = await provider.getParsedMessage(
				mailbox.accountId,
				input.messageId,
			);
			await provider.reply(
				mailbox.accountId,
				original,
				input.body,
				mailbox.email,
			);
		} catch (error) {
			logger.error("[reply] failed", {
				messageId: input.messageId,
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not send the reply. Please try again.",
			});
		}
		return { success: true, threadId: stored.threadId };
	});
