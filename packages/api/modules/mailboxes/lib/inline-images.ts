import { referencedContentIds, replaceCidReferences } from "./cid-references";
import type { InlineImage } from "./email-parser";
import { getAttachment } from "./gmail-client";

/** Total inline image bytes embedded into one email view. */
const MAX_INLINE_BYTES = 6 * 1024 * 1024;

/**
 * Embeds the email's inline (Content-ID) images into its HTML as data URIs
 * so they render in the sandboxed viewers, which never fetch `cid:` URLs.
 * Gmail only; images beyond the size budget are left out (they show as
 * broken-image-free blanks, as before).
 */
export async function embedInlineImages(input: {
	accountId: string;
	messageId: string;
	html: string;
	images: InlineImage[];
}): Promise<string> {
	if (!input.html || input.images.length === 0) {
		return input.html;
	}
	const wanted = referencedContentIds(input.html);
	const dataUris = new Map<string, string>();
	let budget = MAX_INLINE_BYTES;
	for (const image of input.images) {
		const key = image.contentId.toLowerCase();
		if (!wanted.has(key) || dataUris.has(key)) {
			continue;
		}
		let data = image.data;
		if (!data && image.attachmentId) {
			try {
				data =
					(
						await getAttachment(
							input.accountId,
							input.messageId,
							image.attachmentId,
						)
					).data ?? undefined;
			} catch {
				continue;
			}
		}
		if (!data) {
			continue;
		}
		const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
		const bytes = Math.floor((base64.length * 3) / 4);
		if (bytes > budget) {
			continue;
		}
		budget -= bytes;
		dataUris.set(key, `data:${image.mimeType};base64,${base64}`);
	}
	return replaceCidReferences(input.html, dataUris);
}
