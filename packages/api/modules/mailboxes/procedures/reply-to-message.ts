import { ORPCError } from "@orpc/server";
import { getEmailById } from "@repo/database";
import { logger } from "@repo/logs";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import {
	attachmentsInput,
	decodeAttachments,
	sendGmailReply,
	storeSentGmailMessage,
} from "../lib/gmail-compose";
import { getMailProvider } from "../lib/mail-provider";
import { verifyMailboxOwnership } from "../lib/ownership";

/**
 * EmailActionService — reply in the original provider thread.
 *
 * Fetches the original message from the provider (fresh Message-ID and
 * thread id) and replies through the provider's native reply path: Gmail
 * sends with the thread id and In-Reply-To/References, Outlook uses Graph's
 * reply endpoint, IMAP sets the threading headers. Gmail replies can carry
 * attachments (real MIME parts). The client only calls this after the user
 * has selected and confirmed the reply text.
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
			body: z.string().trim().max(20000).default(""),
			attachments: attachmentsInput,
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
		if (!input.body && input.attachments.length === 0) {
			throw new ORPCError("BAD_REQUEST", { message: "Reply is empty" });
		}
		const attachments = decodeAttachments(input.attachments);
		const provider = getMailProvider(mailbox.provider);
		let sentId: string | null = null;
		try {
			const original = await provider.getParsedMessage(
				mailbox.accountId,
				input.messageId,
			);
			if (mailbox.provider === "GOOGLE") {
				({ messageId: sentId } = await sendGmailReply({
					accountId: mailbox.accountId,
					mailboxEmail: mailbox.email,
					original,
					body: input.body,
					attachments,
				}));
			} else {
				// Outlook (Graph reply draft) and IMAP (SMTP) send files too.
				await provider.reply(
					mailbox.accountId,
					original,
					input.body,
					mailbox.email,
					attachments,
				);
			}
		} catch (error) {
			logger.error("[reply] failed", {
				messageId: input.messageId,
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message: "Could not send the reply. Please try again.",
			});
		}
		if (sentId) {
			try {
				await storeSentGmailMessage(mailbox, sentId);
			} catch (error) {
				// Sent fine; the next sync shows it.
				logger.warn("[reply] couldn't store the sent reply yet", {
					error:
						error instanceof Error ? error.message : String(error),
				});
			}
		}
		return { success: true, threadId: stored.threadId, messageId: sentId };
	});
