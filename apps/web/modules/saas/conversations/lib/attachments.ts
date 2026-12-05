/**
 * Outgoing email attachments: same limits as the server
 * (packages/api/modules/mailboxes/lib/mime-builder.ts).
 */

export const MAX_ATTACHMENTS = 10;
export const MAX_ATTACHMENT_BYTES = 18 * 1024 * 1024;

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

export interface AttachmentPayload {
	filename: string;
	mimeType: string;
	data: string;
}

/** Why these files can't be sent together, or null. */
export function validateFiles(files: File[]): string | null {
	if (files.length > MAX_ATTACHMENTS) {
		return `You can attach up to ${MAX_ATTACHMENTS} files.`;
	}
	const total = files.reduce((n, f) => n + f.size, 0);
	if (total > MAX_ATTACHMENT_BYTES) {
		return "Attachments are larger than 18 MB in total.";
	}
	for (const f of files) {
		if (f.size === 0) {
			return `${f.name} is empty.`;
		}
		const ext = f.name.includes(".")
			? (f.name.split(".").pop()?.toLowerCase() ?? "")
			: "";
		if (BLOCKED_EXTENSIONS.has(ext)) {
			return `Gmail doesn't allow .${ext} files (${f.name}).`;
		}
	}
	return null;
}

/** Reads files as base64 for the API. */
export async function toAttachmentPayloads(
	files: File[],
): Promise<AttachmentPayload[]> {
	return Promise.all(
		files.map(
			(file) =>
				new Promise<AttachmentPayload>((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => {
						const url = String(reader.result);
						resolve({
							filename: file.name,
							mimeType: file.type || "application/octet-stream",
							data: url.slice(url.indexOf(",") + 1),
						});
					};
					reader.onerror = () =>
						reject(new Error(`Couldn't read ${file.name}`));
					reader.readAsDataURL(file);
				}),
		),
	);
}

export function formatBytes(bytes: number) {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	if (bytes < 1024 * 1024) {
		return `${Math.round(bytes / 1024)} KB`;
	}
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
