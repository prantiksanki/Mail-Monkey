"use client";

import { orpcClient } from "@shared/lib/orpc-client";
import { useQuery } from "@tanstack/react-query";
import {
	FileArchiveIcon,
	FileIcon,
	FileSpreadsheetIcon,
	FileTextIcon,
	FilmIcon,
	ImageIcon,
	Loader2Icon,
	MusicIcon,
	PaperclipIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { formatBytes } from "../lib/attachments";
import { downloadAttachment } from "../lib/conversations-api";

export interface MessageAttachment {
	attachmentId: string;
	filename: string;
	mimeType: string;
	size: number;
}

/** Thumbnails are fetched only for reasonably small images. */
const THUMBNAIL_MAX_BYTES = 3 * 1024 * 1024;

function iconFor(a: MessageAttachment) {
	const t = a.mimeType;
	const name = a.filename.toLowerCase();
	if (t.startsWith("image/")) {
		return ImageIcon;
	}
	if (t.startsWith("video/")) {
		return FilmIcon;
	}
	if (t.startsWith("audio/")) {
		return MusicIcon;
	}
	if (/sheet|excel|csv/.test(t) || /\.(xlsx?|csv)$/.test(name)) {
		return FileSpreadsheetIcon;
	}
	if (
		/zip|compressed|tar|rar/.test(t) ||
		/\.(zip|rar|7z|tar|gz)$/.test(name)
	) {
		return FileArchiveIcon;
	}
	if (
		t === "application/pdf" ||
		/word|document|text/.test(t) ||
		/\.(pdf|docx?|txt|rtf)$/.test(name)
	) {
		return FileTextIcon;
	}
	return FileIcon;
}

function Thumbnail({
	mailboxId,
	messageId,
	attachment,
}: {
	mailboxId: string;
	messageId: string;
	attachment: MessageAttachment;
}) {
	const { data } = useQuery({
		queryKey: [
			"attachment-thumb",
			mailboxId,
			messageId,
			attachment.attachmentId,
		],
		queryFn: async () => {
			const res = await orpcClient.directory.attachment({
				mailboxId,
				messageId,
				attachmentId: attachment.attachmentId,
			});
			const b64 = res.data.replace(/-/g, "+").replace(/_/g, "/");
			return `data:${attachment.mimeType};base64,${b64}`;
		},
		staleTime: Number.POSITIVE_INFINITY,
	});
	if (!data) {
		return (
			<span className="flex size-full items-center justify-center bg-muted">
				<ImageIcon className="size-5 text-muted-foreground" />
			</span>
		);
	}
	// biome-ignore lint/performance/noImgElement: data-URI thumbnail from the API
	return <img src={data} alt="" className="size-full object-cover" />;
}

/**
 * WhatsApp-style files row in a chat bubble: "📎 N attachments", then one
 * chip per file (type icon or image thumbnail, name, size). Clicking a chip
 * downloads it. Driven by the email's real attachment metadata.
 */
export function MessageAttachments({
	mailboxId,
	messageId,
	attachments,
	canDownload,
}: {
	mailboxId: string | null;
	messageId: string;
	attachments: MessageAttachment[];
	canDownload: boolean;
}) {
	const [busy, setBusy] = useState<string | null>(null);
	if (attachments.length === 0) {
		return null;
	}
	return (
		<div className="mt-2 space-y-1.5">
			<p className="flex items-center gap-1 font-medium text-muted-foreground text-xs">
				<PaperclipIcon className="size-3.5" />
				{attachments.length === 1
					? "1 attachment"
					: `${attachments.length} attachments`}
			</p>
			<ul className="flex flex-wrap gap-1.5">
				{attachments.map((a) => {
					const Icon = iconFor(a);
					const thumb =
						canDownload &&
						!!mailboxId &&
						a.mimeType.startsWith("image/") &&
						a.size <= THUMBNAIL_MAX_BYTES;
					return (
						<li key={a.attachmentId}>
							<button
								type="button"
								disabled={
									!canDownload ||
									!mailboxId ||
									busy === a.attachmentId
								}
								onClick={async (e) => {
									e.stopPropagation();
									if (!mailboxId) {
										return;
									}
									setBusy(a.attachmentId);
									try {
										await downloadAttachment(
											mailboxId,
											messageId,
											a,
										);
									} catch {
										toast.error(
											"Couldn't download the attachment",
										);
									} finally {
										setBusy(null);
									}
								}}
								onDoubleClick={(e) => e.stopPropagation()}
								title={`${a.filename} · ${formatBytes(a.size)}`}
								className="flex max-w-[14rem] items-center gap-2 rounded-lg border bg-background/70 p-1 pr-2 text-left transition-colors hover:bg-muted disabled:cursor-default"
							>
								<span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-primary/10 text-primary">
									{busy === a.attachmentId ? (
										<Loader2Icon className="size-4 animate-spin" />
									) : thumb && mailboxId ? (
										<Thumbnail
											mailboxId={mailboxId}
											messageId={messageId}
											attachment={a}
										/>
									) : (
										<Icon className="size-4" />
									)}
								</span>
								<span className="min-w-0">
									<span className="block truncate text-xs">
										{a.filename}
									</span>
									<span className="block text-[11px] text-muted-foreground">
										{formatBytes(a.size)}
									</span>
								</span>
							</button>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
