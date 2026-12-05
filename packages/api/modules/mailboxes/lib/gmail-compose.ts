import { ORPCError } from "@orpc/server";
import { upsertEmail } from "@repo/database";
import { z } from "zod";
import type { ParsedEmail } from "./email-parser";
import { sendMimeMessage } from "./gmail-client";
import { getMailProvider } from "./mail-provider";
import {
	buildMimeMessage,
	MAX_ATTACHMENTS,
	MAX_ATTACHMENTS_TOTAL_BYTES,
	type MimeAttachment,
	validateAttachments,
} from "./mime-builder";
import { looksLikeHtml, sanitizeOutboundHtml } from "./sanitize-html";

/** Files sent from the apps: base64 content plus name and type. */
export const attachmentsInput = z
	.array(
		z.object({
			filename: z.string().trim().min(1).max(255),
			mimeType: z
				.string()
				.trim()
				.max(255)
				.default("application/octet-stream"),
			/** Standard or URL-safe base64. */
			data: z
				.string()
				.min(1)
				.max(Math.ceil((MAX_ATTACHMENTS_TOTAL_BYTES * 4) / 3) + 16),
		}),
	)
	.max(MAX_ATTACHMENTS)
	.default([]);

export type AttachmentsInput = z.infer<typeof attachmentsInput>;

/** Decodes and validates uploaded files; throws a 400 with a clear reason. */
export function decodeAttachments(input: AttachmentsInput): MimeAttachment[] {
	const files = input.map((a) => ({
		filename: a.filename,
		mimeType: a.mimeType || "application/octet-stream",
		content: Buffer.from(
			a.data.replace(/-/g, "+").replace(/_/g, "/"),
			"base64",
		),
	}));
	const problem = validateAttachments(
		files.map((f) => ({ filename: f.filename, size: f.content.length })),
	);
	if (problem) {
		throw new ORPCError("BAD_REQUEST", { message: problem });
	}
	return files;
}

/** Re-sanitizes HTML bodies; plain text goes out as text/plain. */
function bodyFields(body: string) {
	return looksLikeHtml(body)
		? { body: sanitizeOutboundHtml(body), isHtml: true }
		: { body, isHtml: false };
}

/** A new email through Gmail, with attachments. Returns the sent message id. */
export async function sendGmailEmail(input: {
	accountId: string;
	from: string;
	to: string;
	cc?: string;
	bcc?: string;
	subject: string;
	body: string;
	attachments: MimeAttachment[];
}) {
	const mime = buildMimeMessage({
		from: input.from,
		to: input.to,
		cc: input.cc,
		bcc: input.bcc,
		subject: input.subject,
		...bodyFields(input.body),
		attachments: input.attachments,
	});
	const sent = await sendMimeMessage(input.accountId, mime);
	return { messageId: sent.id ?? null };
}

/**
 * A reply in the original Gmail thread: same recipient rules and threading
 * headers as the provider's reply (Reply-To first, "Re:" once, References
 * chained, threadId passed), plus attachments.
 */
export async function sendGmailReply(input: {
	accountId: string;
	mailboxEmail: string;
	original: ParsedEmail;
	body: string;
	attachments: MimeAttachment[];
}) {
	const { original } = input;
	const messageId = original.headers["message-id"];
	const references = [original.headers.references, messageId]
		.filter(Boolean)
		.join(" ");
	const mime = buildMimeMessage({
		from: input.mailboxEmail,
		to: original.headers["reply-to"] || original.fromEmail,
		subject: /^re:/i.test(original.subject.trim())
			? original.subject
			: `Re: ${original.subject}`,
		...bodyFields(input.body),
		inReplyTo: messageId,
		references: references || undefined,
		attachments: input.attachments,
	});
	const sent = await sendMimeMessage(
		input.accountId,
		mime,
		original.threadId,
	);
	return { messageId: sent.id ?? null };
}

/** Stores a just-sent Gmail message so it shows in the conversation at once. */
export async function storeSentGmailMessage(
	mailbox: { id: string; accountId: string },
	messageId: string,
) {
	const sent = await getMailProvider("GOOGLE").getParsedMessage(
		mailbox.accountId,
		messageId,
	);
	await upsertEmail({
		id: sent.id,
		mailboxId: mailbox.id,
		threadId: sent.threadId,
		from: sent.from,
		fromEmail: sent.fromEmail,
		to: sent.to,
		subject: sent.subject,
		snippet: sent.snippet,
		bodyText: sent.bodyText,
		bodyHtml: sent.bodyHtml,
		labelIds: sent.labelIds,
		isUnread: sent.labelIds.includes("UNREAD"),
		internalDate: sent.date,
		attachmentCount: sent.attachments.length,
		attachments: sent.attachments,
	});
	return sent;
}
