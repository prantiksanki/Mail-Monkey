/** Pure helpers for inline (`cid:`) image references in email HTML. */

/** Content-IDs the HTML references as `cid:…` (in src or background). */
export function referencedContentIds(html: string): Set<string> {
	const ids = new Set<string>();
	for (const match of html.matchAll(/cid:([^"'\s)>]+)/gi)) {
		ids.add(decodeURIComponent(match[1]).toLowerCase());
	}
	return ids;
}

/** Replaces `cid:<id>` references with the given data URIs. Pure. */
export function replaceCidReferences(
	html: string,
	dataUris: Map<string, string>,
): string {
	return html.replace(/cid:([^"'\s)>]+)/gi, (whole, id: string) => {
		const uri = dataUris.get(decodeURIComponent(id).toLowerCase());
		return uri ?? whole;
	});
}
