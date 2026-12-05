import { describe, expect, it } from "vitest";
import { referencedContentIds, replaceCidReferences } from "./cid-references";
import { type GmailMessage, parseGmailMessage } from "./email-parser";
import {
	buildMimeMessage,
	encodeHeaderValue,
	MAX_ATTACHMENTS_TOTAL_BYTES,
	toGmailRaw,
	validateAttachments,
} from "./mime-builder";

const b64url = (text: string, encoding: BufferEncoding = "utf-8") =>
	Buffer.from(text, encoding)
		.toString("base64")
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");

function message(payload: Partial<GmailMessage["payload"]>): GmailMessage {
	return {
		id: "m1",
		threadId: "t1",
		snippet: "",
		internalDate: "1764000000000",
		labelIds: ["INBOX"],
		payload: {
			...payload,
			headers: [
				{ name: "From", value: "Render <no-reply@render.com>" },
				{ name: "To", value: "me@x.com" },
				{ name: "Subject", value: "Notice" },
				...(payload.headers ?? []),
			],
		},
	};
}

describe("parseGmailMessage — full bodies", () => {
	it("joins every body part instead of keeping only the first", () => {
		// Apple Mail style: the HTML body is split around an inline image.
		const parsed = parseGmailMessage(
			message({
				mimeType: "multipart/mixed",
				headers: [],
				parts: [
					{
						mimeType: "multipart/alternative",
						parts: [
							{
								mimeType: "text/plain",
								body: { size: 5, data: b64url("Part one") },
							},
							{
								mimeType: "text/html",
								body: {
									size: 5,
									data: b64url("<p>Part one</p>"),
								},
							},
						],
					},
					{
						mimeType: "image/png",
						filename: "logo.png",
						headers: [
							{ name: "Content-ID", value: "<logo@x>" },
							{ name: "Content-Disposition", value: "inline" },
						],
						body: { size: 10, attachmentId: "att-logo" },
					},
					{
						mimeType: "multipart/alternative",
						parts: [
							{
								mimeType: "text/plain",
								body: { size: 5, data: b64url("Part two") },
							},
							{
								mimeType: "text/html",
								body: {
									size: 5,
									data: b64url("<p>Part two</p>"),
								},
							},
						],
					},
				],
			}),
		);
		expect(parsed.bodyHtml).toBe("<p>Part one</p>\n<p>Part two</p>");
		expect(parsed.bodyText).toBe("Part one\n\nPart two");
		// The inline image is part of the body, not a listed attachment.
		expect(parsed.attachments).toEqual([]);
		expect(parsed.inlineImages).toEqual([
			{
				contentId: "logo@x",
				mimeType: "image/png",
				attachmentId: "att-logo",
				data: undefined,
			},
		]);
	});

	it("does not treat an attached text or HTML file as the body", () => {
		const parsed = parseGmailMessage(
			message({
				mimeType: "multipart/mixed",
				headers: [],
				parts: [
					{
						mimeType: "text/plain",
						body: { size: 4, data: b64url("Body") },
					},
					{
						mimeType: "text/plain",
						filename: "notes.txt",
						headers: [
							{
								name: "Content-Disposition",
								value: 'attachment; filename="notes.txt"',
							},
						],
						body: { size: 9, attachmentId: "att-notes" },
					},
				],
			}),
		);
		expect(parsed.bodyText).toBe("Body");
		expect(parsed.attachments.map((a) => a.filename)).toEqual([
			"notes.txt",
		]);
	});

	it("decodes parts by their charset", () => {
		const parsed = parseGmailMessage(
			message({
				mimeType: "text/plain",
				headers: [
					{
						name: "Content-Type",
						value: 'text/plain; charset="windows-1252"',
					},
				],
				body: { size: 6, data: b64url("Café résumé", "latin1") },
			}),
		);
		expect(parsed.bodyText).toBe("Café résumé");
	});

	it("keeps a very long single-part HTML email whole", () => {
		const long = `<div>${"Lorem ipsum dolor sit amet. ".repeat(5000)}</div>`;
		const parsed = parseGmailMessage(
			message({
				mimeType: "text/html",
				headers: [],
				body: { size: long.length, data: b64url(long) },
			}),
		);
		expect(parsed.bodyHtml).toBe(long);
	});
});

describe("inline images", () => {
	it("finds and replaces cid references", () => {
		const html =
			'<img src="cid:logo@x"><div style="background:url(cid:bg@x)"></div><img src="https://a/b.png">';
		expect([...referencedContentIds(html)]).toEqual(["logo@x", "bg@x"]);
		const out = replaceCidReferences(
			html,
			new Map([["logo@x", "data:image/png;base64,AAA"]]),
		);
		expect(out).toContain('src="data:image/png;base64,AAA"');
		// Unknown ids are left as they were.
		expect(out).toContain("cid:bg@x");
	});
});

describe("buildMimeMessage", () => {
	it("builds multipart/mixed with real base64 attachments", () => {
		const mime = buildMimeMessage({
			from: "me@x.com",
			to: "sanyam@y.com",
			subject: "Report",
			body: "See attached.",
			attachments: [
				{
					filename: "report.pdf",
					mimeType: "application/pdf",
					content: Buffer.from("%PDF-1.4 test"),
				},
				{
					filename: "photo.jpg",
					mimeType: "image/jpeg",
					content: Buffer.from([0xff, 0xd8, 0xff]),
				},
			],
		});
		expect(mime).toMatch(
			/Content-Type: multipart\/mixed; boundary="mm_[0-9a-f]+"/,
		);
		expect(mime).toContain(
			'Content-Disposition: attachment; filename="report.pdf"',
		);
		expect(mime).toContain(Buffer.from("%PDF-1.4 test").toString("base64"));
		expect(mime).toContain("Content-Type: image/jpeg");
		expect(mime.trim().endsWith("--")).toBe(true);
	});

	it("adds reply threading headers and encodes non-ASCII subjects", () => {
		const mime = buildMimeMessage({
			from: "me@x.com",
			to: "a@b.com",
			subject: "Re: नमस्ते",
			body: "ok",
			inReplyTo: "<orig@mail>",
			references: "<root@mail> <orig@mail>",
		});
		expect(mime).toContain("In-Reply-To: <orig@mail>");
		expect(mime).toContain("References: <root@mail> <orig@mail>");
		expect(mime).toContain(`Subject: ${encodeHeaderValue("Re: नमस्ते")}`);
		expect(mime).not.toContain("multipart");
	});

	it("strips header injection from recipients", () => {
		const mime = buildMimeMessage({
			from: "me@x.com",
			to: "a@b.com\r\nBcc: evil@c.com",
			subject: "Hi",
			body: "x",
		});
		expect(mime).not.toMatch(/^Bcc:/m);
		expect(toGmailRaw(mime)).not.toMatch(/[+/=]/);
	});
});

describe("validateAttachments", () => {
	it("rejects blocked types, empty files and oversize totals", () => {
		expect(
			validateAttachments([{ filename: "a.pdf", size: 10 }]),
		).toBeNull();
		expect(
			validateAttachments([{ filename: "setup.exe", size: 10 }]),
		).toMatch(/\.exe/);
		expect(
			validateAttachments([{ filename: "empty.txt", size: 0 }]),
		).toMatch(/empty/);
		expect(
			validateAttachments([
				{ filename: "big.zip", size: MAX_ATTACHMENTS_TOTAL_BYTES + 1 },
			]),
		).toMatch(/18 MB/);
	});
});
