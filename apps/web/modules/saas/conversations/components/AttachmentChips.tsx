"use client";

import { FileIcon, FilmIcon, XIcon } from "lucide-react";
import { useEffect, useMemo } from "react";
import { formatBytes } from "../lib/attachments";

/** Selected files before sending: image thumbnails, size, remove button. */
export function AttachmentChips({
	files,
	onRemove,
}: {
	files: File[];
	onRemove: (index: number) => void;
}) {
	const previews = useMemo(
		() =>
			files.map((f) =>
				f.type.startsWith("image/") ? URL.createObjectURL(f) : null,
			),
		[files],
	);
	useEffect(
		() => () => {
			for (const url of previews) {
				if (url) {
					URL.revokeObjectURL(url);
				}
			}
		},
		[previews],
	);

	if (files.length === 0) {
		return null;
	}
	return (
		<ul
			className="flex gap-2 overflow-x-auto pt-1 pb-1"
			aria-label="Attachments"
		>
			{files.map((f, i) => (
				<li
					key={`${f.name}-${f.size}-${i}`}
					className="relative flex w-44 shrink-0 items-center gap-2 rounded-xl border bg-muted/40 p-1.5"
				>
					<span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/10 text-primary">
						{previews[i] ? (
							// biome-ignore lint/performance/noImgElement: local blob preview
							<img
								src={previews[i] as string}
								alt=""
								className="size-full object-cover"
							/>
						) : f.type.startsWith("video/") ? (
							<FilmIcon className="size-5" />
						) : (
							<FileIcon className="size-5" />
						)}
					</span>
					<span className="min-w-0 flex-1">
						<span className="line-clamp-2 break-all text-xs">
							{f.name}
						</span>
						<span className="block text-[11px] text-muted-foreground">
							{formatBytes(f.size)}
						</span>
					</span>
					<button
						type="button"
						onClick={() => onRemove(i)}
						className="-top-1.5 -right-1.5 absolute rounded-full bg-foreground p-0.5 text-background"
						aria-label={`Remove ${f.name}`}
					>
						<XIcon className="size-3" />
					</button>
				</li>
			))}
		</ul>
	);
}
