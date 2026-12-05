// Local interfaces matching Gmail API response shape.
// gmail-client.ts returns untyped `res.data`, so we define the structure here.

interface GmailHeader {
	name: string;
	value: string;
}

interface GmailBody {
	data?: string;
	size: number;
	attachmentId?: string;
}

export interface GmailMessagePart {
	mimeType: string;
	filename?: string;
	body?: GmailBody;
	parts?: GmailMessagePart[];
	headers?: GmailHeader[];
}

export interface GmailMessage {
	id: string;
	threadId: string;
	snippet: string;
	internalDate: string;
	labelIds: string[];
	payload: {
		mimeType?: string;
		headers: GmailHeader[];
		body?: GmailBody;
		parts?: GmailMessagePart[];
	};
}

export interface ParsedAttachment {
	attachmentId: string;
	filename: string;
	mimeType: string;
	size: number;
}

/** An image the HTML body references as `cid:<contentId>`. */
export interface InlineImage {
	contentId: string;
	mimeType: string;
	attachmentId?: string;
	/** base64url data when Gmail embedded it in the message. */
	data?: string;
}

export interface ParsedEmail {
	id: string;
	threadId: string;
	from: string;
	fromEmail: string;
	to: string;
	toEmail: string;
	subject: string;
	snippet: string;
	bodyText: string;
	bodyHtml: string;
	date: Date;
	labelIds: string[];
	headers: Record<string, string>;
	attachments: ParsedAttachment[];
	/** Images referenced from the HTML body by Content-ID. */
	inlineImages?: InlineImage[];
}

function getHeader(headers: GmailHeader[], name: string): string {
	return (
		headers.find((h) => h.name.toLowerCase() === name.toLowerCase())
			?.value ?? ""
	);
}

function decodeHtmlEntities(text: string): string {
	return text
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&apos;/g, "'")
		.replace(/&nbsp;/g, " ")
		.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
			String.fromCharCode(Number.parseInt(hex, 16)),
		);
}

function extractEmail(headerValue: string): string {
	const match = headerValue.match(/<([^>]+)>/);
	return (match ? match[1] : headerValue).toLowerCase().trim();
}

function decodeBase64Url(data: string, charset = "utf-8"): string {
	const bytes = Buffer.from(
		data.replace(/-/g, "+").replace(/_/g, "/"),
		"base64",
	);
	try {
		return new TextDecoder(charset.toLowerCase()).decode(bytes);
	} catch {
		// Unknown charset label — UTF-8 is the best guess.
		return bytes.toString("utf-8");
	}
}

function partHeader(part: GmailMessagePart, name: string): string {
	return (
		part.headers?.find((h) => h.name.toLowerCase() === name)?.value ?? ""
	);
}

/** `charset` parameter of a part's Content-Type (e.g. windows-1252). */
function partCharset(part: GmailMessagePart): string {
	const match = partHeader(part, "content-type").match(
		/charset\s*=\s*"?([^";\s]+)"?/i,
	);
	return match?.[1] ?? "utf-8";
}

/** A file attached to the email rather than (part of) its body. */
function isAttachmentPart(part: GmailMessagePart): boolean {
	return (
		!!part.filename ||
		/^\s*attachment/i.test(partHeader(part, "content-disposition"))
	);
}

// A part is an attachment when it carries a filename and either has its own
// attachmentId (large attachment, fetched separately) or inline body data
// (small attachment, e.g. under ~a few KB, embedded directly). Body parts
// (text/plain, text/html) never have a filename, so this doesn't conflict
// with findBodyPart above.
function findAttachments(parts: GmailMessagePart[]): ParsedAttachment[] {
	const attachments: ParsedAttachment[] = [];
	for (const part of parts) {
		if (
			part.filename &&
			part.body?.attachmentId &&
			!isInlineImagePart(part)
		) {
			attachments.push({
				attachmentId: part.body.attachmentId,
				filename: part.filename,
				mimeType: part.mimeType,
				size: part.body.size ?? 0,
			});
		}
		if (part.parts) {
			attachments.push(...findAttachments(part.parts));
		}
	}
	return attachments;
}

/**
 * Every body part of `mimeType`, in document order. Mail clients often split
 * one body into several parts (e.g. around inline images, or a forwarded
 * message), so taking only the first part truncates the email.
 */
function findBodyParts(parts: GmailMessagePart[], mimeType: string): string[] {
	const found: string[] = [];
	for (const part of parts) {
		if (
			part.mimeType === mimeType &&
			part.body?.data &&
			!isAttachmentPart(part)
		) {
			found.push(decodeBase64Url(part.body.data, partCharset(part)));
		}
		if (part.parts) {
			found.push(...findBodyParts(part.parts, mimeType));
		}
	}
	return found;
}

function findInlineImages(parts: GmailMessagePart[]): InlineImage[] {
	const images: InlineImage[] = [];
	for (const part of parts) {
		const contentId = partHeader(part, "content-id")
			.trim()
			.replace(/^<|>$/g, "");
		if (contentId && part.mimeType.startsWith("image/")) {
			images.push({
				contentId,
				mimeType: part.mimeType,
				attachmentId: part.body?.attachmentId,
				data: part.body?.data,
			});
		}
		if (part.parts) {
			images.push(...findInlineImages(part.parts));
		}
	}
	return images;
}

/** Inline (Content-ID) images are shown in the body, not listed as files. */
function isInlineImagePart(part: GmailMessagePart): boolean {
	return (
		!!partHeader(part, "content-id") &&
		part.mimeType.startsWith("image/") &&
		!/^\s*attachment/i.test(partHeader(part, "content-disposition"))
	);
}

export function parseGmailMessage(message: GmailMessage): ParsedEmail {
	const headers = message.payload.headers ?? [];
	const fromHeader = getHeader(headers, "From");
	const toHeader = getHeader(headers, "To");

	let bodyText = "";
	let bodyHtml = "";
	let attachments: ParsedAttachment[] = [];
	let inlineImages: InlineImage[] = [];
	if (message.payload.parts) {
		bodyText = findBodyParts(message.payload.parts, "text/plain").join(
			"\n\n",
		);
		bodyHtml = findBodyParts(message.payload.parts, "text/html").join("\n");
		attachments = findAttachments(message.payload.parts);
		inlineImages = findInlineImages(message.payload.parts);
	} else if (message.payload.body?.data) {
		const decoded = decodeBase64Url(
			message.payload.body.data,
			partCharset(message.payload as GmailMessagePart),
		);
		if (message.payload.mimeType === "text/html") {
			bodyHtml = decoded;
		} else {
			bodyText = decoded;
		}
	}

	const headersMap: Record<string, string> = {};
	for (const h of headers) {
		headersMap[h.name.toLowerCase()] = h.value;
	}

	return {
		id: message.id,
		threadId: message.threadId,
		from: fromHeader,
		fromEmail: extractEmail(fromHeader),
		to: toHeader,
		toEmail: extractEmail(toHeader),
		subject: decodeHtmlEntities(getHeader(headers, "Subject")),
		snippet: decodeHtmlEntities(message.snippet),
		bodyText,
		bodyHtml,
		date: new Date(Number(message.internalDate)),
		labelIds: message.labelIds,
		headers: headersMap,
		attachments,
		inlineImages,
	};
}
