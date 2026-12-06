import { ORPCError } from "@orpc/server";
import { db, getEmailById, upsertEmail } from "@repo/database";
import { logger } from "@repo/logs";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";
import type { ParsedEmail } from "../../mailboxes/lib/email-parser";
import { sendEmailForMailbox } from "../../mailboxes/lib/email-sender";
import { getAttachment } from "../../mailboxes/lib/gmail-client";
import {
	attachmentsInput,
	decodeAttachments,
} from "../../mailboxes/lib/gmail-compose";
import {
	classifyCalendarError,
	createGoogleMeet,
	createOpenMeetSpace,
} from "../../mailboxes/lib/calendar-client";
import { embedInlineImages } from "../../mailboxes/lib/inline-images";
import { getMailProvider } from "../../mailboxes/lib/mail-provider";
import { verifyMailboxOwnership } from "../../mailboxes/lib/ownership";
import { indexMailboxDirectory } from "../lib/directory-service";

const emailAddress = z.string().trim().toLowerCase().email().max(320);

/**
 * "New chat": send a first email to an address. The sent message is stored
 * and indexed straight away so the conversation exists and opens at once —
 * it is a real Gmail message, never a placeholder.
 */
export const startChat = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/conversations/start",
		tags: ["Conversations"],
		summary: "Start a conversation by sending an email",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			to: emailAddress,
			subject: z.string().trim().min(1, "Subject is required").max(300),
			body: z.string().trim().min(1, "Message is required").max(50_000),
			attachments: attachmentsInput,
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const attachments = decodeAttachments(input.attachments);
		const { messageId } = await sendEmailForMailbox(mailbox.provider, {
			accountId: mailbox.accountId,
			from: mailbox.email,
			to: input.to,
			subject: input.subject,
			body: input.body,
			attachments,
		});

		let organizationId: string | null = null;
		if (messageId) {
			try {
				const sent = await getMailProvider(
					mailbox.provider,
				).getParsedMessage(mailbox.accountId, messageId);
				await storeEmail(mailbox.id, sent);
				await indexMailboxDirectory(mailbox);
				const row = await db.email.findFirst({
					where: { id: messageId, mailboxId: mailbox.id },
					select: { organizationId: true },
				});
				organizationId = row?.organizationId ?? null;
			} catch (error) {
				// Sent fine; the next sync will pick the message up.
				logger.warn(
					"[start-chat] Couldn't store the sent message yet",
					{
						mailboxId: mailbox.id,
						error:
							error instanceof Error
								? error.message
								: String(error),
					},
				);
			}
		}
		return { success: true, messageId, organizationId };
	});

/**
 * Chat "Call" button: creates a Google Meet right now and emails the link to
 * the other person (it lands in the conversation as a normal message). The
 * caller joins straight away from the returned link. The space is created
 * open, so neither side has to be admitted; if the account can't create open
 * spaces yet, a regular calendar Meet link is used instead (`open: false`).
 */
export const startCall = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/conversations/call",
		tags: ["Conversations"],
		summary: "Start a Google Meet call and send the link to the other side",
	})
	.input(z.object({ mailboxId: z.string(), to: emailAddress }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		if (mailbox.provider !== "GOOGLE") {
			throw new ORPCError("BAD_REQUEST", {
				message: "Calls need a Gmail mailbox (they use Google Meet).",
			});
		}

		let meetLink: string;
		let open = true;
		try {
			({ meetLink } = await createOpenMeetSpace(mailbox.accountId));
		} catch (error) {
			logger.warn("[start-call] Open Meet space unavailable", {
				mailboxId: mailbox.id,
				error: error instanceof Error ? error.message : String(error),
			});
			open = false;
			try {
				const now = Date.now();
				({ meetLink } = await createGoogleMeet(mailbox.accountId, {
					summary: "Mail Monkey call",
					startIso: new Date(now).toISOString(),
					endIso: new Date(now + 3_600_000).toISOString(),
				}));
			} catch (fallback) {
				const result = classifyCalendarError(fallback);
				if (result.status === "needsReconnect") {
					throw new ORPCError("BAD_REQUEST", {
						message:
							"Reconnect your Google account to start calls.",
					});
				}
				throw new ORPCError("INTERNAL_SERVER_ERROR", {
					message: "Couldn't create a Google Meet link.",
				});
			}
		}

		const { messageId } = await sendEmailForMailbox("GOOGLE", {
			accountId: mailbox.accountId,
			from: mailbox.email,
			to: input.to,
			subject: "📞 Join my call",
			body: `I'm on a call right now. Join with Google Meet:

${meetLink}`,
		});
		if (messageId) {
			try {
				const sent = await getMailProvider("GOOGLE").getParsedMessage(
					mailbox.accountId,
					messageId,
				);
				await storeEmail(mailbox.id, sent);
				await indexMailboxDirectory(mailbox);
			} catch {
				// Sent fine; the next sync stores it.
			}
		}
		return { meetLink, open, messageId };
	});

const messageInput = z.object({
	mailboxId: z.string(),
	messageId: z.string(),
});

/** Full original email with recipients and attachments, for the details panel. */
export const getMessageDetails = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/conversation-messages/{messageId}",
		tags: ["Conversations"],
		summary: "Get an email's full details and attachments",
	})
	.input(messageInput)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const local = await getEmailById(mailbox.id, input.messageId);
		if (!local) {
			throw new ORPCError("NOT_FOUND", { message: "Email not found" });
		}
		let live: ParsedEmail | null = null;
		if (mailbox.provider !== "OUTLOOK") {
			try {
				live = await getMailProvider(mailbox.provider).getParsedMessage(
					mailbox.accountId,
					local.id,
				);
			} catch (error) {
				logger.warn(
					"[message-details] Live fetch failed; using stored copy",
					{
						mailboxId: mailbox.id,
						error:
							error instanceof Error
								? error.message
								: String(error),
					},
				);
			}
		}
		// The full email from the provider (all body parts) with its inline
		// images embedded; the stored copy is the fallback.
		let bodyHtml = live?.bodyHtml || local.bodyHtml;
		if (
			live &&
			mailbox.provider === "GOOGLE" &&
			live.inlineImages?.length
		) {
			try {
				bodyHtml = await embedInlineImages({
					accountId: mailbox.accountId,
					messageId: local.id,
					html: bodyHtml,
					images: live.inlineImages,
				});
			} catch (error) {
				logger.warn("[message-details] Inline images skipped", {
					error:
						error instanceof Error ? error.message : String(error),
				});
			}
		}
		return {
			id: local.id,
			threadId: local.threadId,
			from: local.from,
			fromEmail: local.fromEmail,
			to: local.to,
			cc: live?.headers.cc ?? null,
			// Only present on mail the user sent.
			bcc: live?.headers.bcc ?? null,
			subject: local.subject,
			date: local.internalDate.toISOString(),
			bodyHtml,
			bodyText: live?.bodyText || local.bodyText,
			isOutgoing: local.isOutgoing ?? false,
			attachments: (live?.attachments ?? []).map((a) => ({
				attachmentId: a.attachmentId,
				filename: a.filename,
				mimeType: a.mimeType,
				size: a.size,
			})),
			canDownloadAttachments: mailbox.provider === "GOOGLE",
		};
	});

/** One attachment's bytes (base64url), Gmail only. */
export const getMessageAttachment = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/conversation-messages/{messageId}/attachments/{attachmentId}",
		tags: ["Conversations"],
		summary: "Download an attachment",
	})
	.input(messageInput.extend({ attachmentId: z.string().min(1).max(2000) }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		if (mailbox.provider !== "GOOGLE") {
			throw new ORPCError("BAD_REQUEST", {
				message:
					"Attachments can be downloaded for Gmail mailboxes only.",
			});
		}
		const local = await getEmailById(mailbox.id, input.messageId);
		if (!local) {
			throw new ORPCError("NOT_FOUND", { message: "Email not found" });
		}
		const res = await getAttachment(
			mailbox.accountId,
			local.id,
			input.attachmentId,
		);
		if (!res.data) {
			throw new ORPCError("NOT_FOUND", {
				message: "Attachment not found",
			});
		}
		return { data: res.data, size: res.size ?? 0 };
	});

/** Forward an email (the client confirms before calling). */
export const forwardMessage = protectedProcedure
	.use(userExpensiveLimiter)
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/conversation-messages/{messageId}/forward",
		tags: ["Conversations"],
		summary: "Forward an email",
	})
	.input(
		messageInput.extend({
			to: emailAddress,
			note: z.string().max(10_000).optional(),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const local = await getEmailById(mailbox.id, input.messageId);
		if (!local) {
			throw new ORPCError("NOT_FOUND", { message: "Email not found" });
		}
		const provider = getMailProvider(mailbox.provider);
		const email = await provider.getParsedMessage(
			mailbox.accountId,
			local.id,
		);
		await provider.forward(
			mailbox.accountId,
			email,
			input.to,
			input.note?.trim() || undefined,
			undefined,
			mailbox.email,
		);
		return { success: true };
	});

async function storeEmail(mailboxId: string, email: ParsedEmail) {
	await upsertEmail({
		id: email.id,
		mailboxId,
		threadId: email.threadId,
		from: email.from,
		fromEmail: email.fromEmail,
		to: email.to,
		subject: email.subject,
		snippet: email.snippet,
		bodyText: email.bodyText,
		bodyHtml: email.bodyHtml,
		labelIds: email.labelIds,
		isUnread: email.labelIds.includes("UNREAD"),
		internalDate: email.date,
	});
}
