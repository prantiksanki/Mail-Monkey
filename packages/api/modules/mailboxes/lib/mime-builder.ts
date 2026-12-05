import { randomBytes } from "node:crypto";

/**
 * RFC 5322 / MIME message construction for the Gmail API: plain or HTML
 * bodies, multipart/mixed with real attachments, RFC 2047 encoded headers
 * (non-ASCII subjects and file names), and reply threading headers.
 * Pure (no I/O) so it can be unit-tested.
 */

export interface MimeAttachment {
	filename: string;
	mimeType: string;
	content: Buffer;
}

export interface MimeMessage {
	from: string;
	to: string;
	cc?: string;
	bcc?: string;
	subject: string;
	/** Plain text, or HTML when `isHtml` is set. */
	body: string;
	isHtml?: boolean;
	inReplyTo?: string;
	references?: string;
	attachments?: MimeAttachment[];
}

/** Gmail's total message limit is 25 MB; base64 adds ~37%, so cap raw files. */
export const MAX_ATTACHMENTS_TOTAL_BYTES = 18 * 1024 * 1024;
export const MAX_ATTACHMENTS = 10;

/** Extensions Gmail refuses to send (it rejects the whole message). */
const BLOCKED_EXTENSIONS = new Set([
	"ade",
	"adp",
	"apk",
	"appx",
	"appxbundle",
	"bat",
	"cab",
	"chm",
	"cmd",
	"com",
	"cpl",
	"dll",
	"dmg",
	"ex_",
	"exe",
	"hta",
	"ins",
	"isp",
	"iso",
	"jar",
	"js",
	"jse",
	"lib",
	"lnk",
	"mde",
	"msc",
	"msi",
	"msix",
	"msixbundle",
	"msp",
	"mst",
	"nsh",
	"pif",
	"ps1",
	"scr",
	"sct",
	"shb",
	"sys",
	"vb",
	"vbe",
	"vbs",
	"vxd",
	"wsc",
	"wsf",
	"wsh",
]);

/** Why an attachment set can't be sent, or null if it's fine. */
export function validateAttachments(
	attachments: { filename: string; size: number }[],
): string | null {
	if (attachments.length > MAX_ATTACHMENTS) {
		return `You can attach up to ${MAX_ATTACHMENTS} files.`;
	}
	const total = attachments.reduce((n, a) => n + a.size, 0);
	if (total > MAX_ATTACHMENTS_TOTAL_BYTES) {
		return "Attachments are larger than 18 MB in total.";
	}
	for (const a of attachments) {
		if (a.size === 0) {
			return `${a.filename} is empty.`;
		}
		const ext = a.filename.split(".").pop()?.toLowerCase() ?? "";
		if (a.filename.includes(".") && BLOCKED_EXTENSIONS.has(ext)) {
			return `Gmail doesn't allow .${ext} files (${a.filename}).`;
		}
	}
	return null;
}

/** RFC 2047 encoded-word for header values that aren't plain ASCII. */
export function encodeHeaderValue(value: string): string {
	const clean = value.replace(/[\r\n]+/g, " ");
	if (/^[\x20-\x7e]*$/.test(clean)) {
		return clean;
	}
	return `=?UTF-8?B?${Buffer.from(clean, "utf-8").toString("base64")}?=`;
}

/** Strips CR/LF so header values can't inject extra headers. */
function oneLine(value: string): string {
	return value.replace(/[\r\n]+/g, " ").trim();
}

function base64Lines(content: Buffer): string {
	return content.toString("base64").replace(/(.{76})/g, "$1\r\n");
}

function safeFilename(name: string): string {
	const base = oneLine(name).replace(/["\\]/g, "_") || "attachment";
	return base.slice(0, 200);
}

/** Builds the full MIME message text (CRLF line endings). */
export function buildMimeMessage(message: MimeMessage): string {
	const headers = [
		`From: ${oneLine(message.from)}`,
		`To: ${oneLine(message.to)}`,
	];
	if (message.cc) {
		headers.push(`Cc: ${oneLine(message.cc)}`);
	}
	if (message.bcc) {
		headers.push(`Bcc: ${oneLine(message.bcc)}`);
	}
	headers.push(`Subject: ${encodeHeaderValue(message.subject)}`);
	if (message.inReplyTo) {
		headers.push(`In-Reply-To: ${oneLine(message.inReplyTo)}`);
	}
	if (message.references) {
		headers.push(`References: ${oneLine(message.references)}`);
	}
	headers.push("MIME-Version: 1.0");

	const bodyPart = [
		`Content-Type: ${message.isHtml ? "text/html" : "text/plain"}; charset="UTF-8"`,
		"Content-Transfer-Encoding: base64",
		"",
		base64Lines(Buffer.from(message.body, "utf-8")),
	].join("\r\n");

	const attachments = message.attachments ?? [];
	if (attachments.length === 0) {
		return `${headers.join("\r\n")}\r\n${bodyPart}`;
	}

	const boundary = `mm_${randomBytes(12).toString("hex")}`;
	headers.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
	const parts = [bodyPart];
	for (const a of attachments) {
		const name = safeFilename(a.filename);
		const encodedName = encodeHeaderValue(name);
		const mimeType = /^[\w.+-]+\/[\w.+-]+$/.test(a.mimeType)
			? a.mimeType
			: "application/octet-stream";
		parts.push(
			[
				`Content-Type: ${mimeType}; name="${encodedName}"`,
				`Content-Disposition: attachment; filename="${encodedName}"`,
				"Content-Transfer-Encoding: base64",
				"",
				base64Lines(a.content),
			].join("\r\n"),
		);
	}
	return `${headers.join("\r\n")}\r\n\r\n${parts
		.map((p) => `--${boundary}\r\n${p}`)
		.join("\r\n")}\r\n--${boundary}--\r\n`;
}

/** base64url of the message, as the Gmail API's `raw` field expects. */
export function toGmailRaw(mime: string): string {
	return Buffer.from(mime, "utf-8")
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
}
