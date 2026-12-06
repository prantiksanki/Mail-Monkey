"use client";

import { AsciiHeader } from "@repo/ui/components/ascii-header";
import {
	CheckIcon,
	CopyIcon,
	ExternalLinkIcon,
	GlobeIcon,
	Loader2Icon,
} from "lucide-react";
import type { PropsWithChildren } from "react";

import { PhonePreview } from "./PhonePreview";
import type { MyPageState } from "./useMyPageState";

export function MyPageShell({
	state,
	children,
}: PropsWithChildren<{ state: MyPageState }>) {
	const {
		blocks,
		design,
		isLoading,
		hasUsername,
		displayUrl,
		copied,
		onCopyLink,
		onViewLive,
		onSave,
		saving,
	} = state;

	return (
		<div className="relative isolate mx-auto flex max-w-6xl flex-col gap-6">
			<AsciiHeader />
			<header className="flex flex-wrap items-center justify-between gap-4">
				<div>
					<h1 className="font-semibold text-3xl tracking-[-0.025em]">
						My Page
					</h1>
					<p className="mt-1 text-muted-foreground text-sm">
						Change something, check the preview, then save.
					</p>
				</div>
				<button
					type="button"
					onClick={onSave}
					disabled={saving || isLoading}
					className="flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-[#2a2c3a] to-[#0e0f17] px-7 font-medium text-sm text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_28px_-16px_rgba(10,10,30,0.8)] transition-transform hover:-translate-y-px disabled:opacity-60"
				>
					{saving ? (
						<Loader2Icon className="size-4 animate-spin" />
					) : (
						<CheckIcon className="size-4" />
					)}
					{saving ? "Saving…" : "Save changes"}
				</button>
			</header>

			{/* Where the page lives, with the two things you do with its link. */}
			<div className="flex flex-wrap items-center gap-3 rounded-3xl bg-gradient-to-r from-primary-soft to-muted/40 p-3 pl-4">
				<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-primary shadow-sm">
					<GlobeIcon className="size-5" />
				</span>
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-xs">
						Your public page
					</p>
					<p className="truncate font-medium text-[15px]">
						{hasUsername ? displayUrl : "Choose a username first"}
					</p>
				</div>
				<button
					type="button"
					onClick={onCopyLink}
					disabled={!hasUsername}
					className="flex h-10 items-center gap-2 rounded-full bg-card px-4 font-medium text-[13px] shadow-sm transition-colors hover:bg-muted disabled:opacity-50"
				>
					{copied ? (
						<CheckIcon className="size-4 text-emerald-600" />
					) : (
						<CopyIcon className="size-4" />
					)}
					{copied ? "Copied" : "Copy link"}
				</button>
				<button
					type="button"
					onClick={onViewLive}
					disabled={!hasUsername}
					className="flex h-10 items-center gap-2 rounded-full bg-card px-4 font-medium text-[13px] shadow-sm transition-colors hover:bg-muted disabled:opacity-50"
				>
					<ExternalLinkIcon className="size-4" />
					Open page
				</button>
			</div>

			{isLoading ? (
				<div className="flex items-center justify-center gap-2 py-24 text-muted-foreground text-sm">
					<Loader2Icon className="size-4 animate-spin" />
					Loading your page…
				</div>
			) : (
				<div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
					<div className="flex min-w-0 flex-col gap-5">
						{children}
					</div>
					<aside className="min-w-0 rounded-3xl bg-muted/40 p-4 xl:sticky xl:top-0">
						<p className="mb-3 flex items-center justify-center gap-2 font-medium text-muted-foreground text-xs">
							<span className="size-2 rounded-full bg-emerald-500" />
							Live preview
						</p>
						<PhonePreview blocks={blocks} design={design} />
					</aside>
				</div>
			)}
		</div>
	);
}
