"use client";

import { Button } from "@repo/ui/components/button";
import { useConfirmationAlert } from "@saas/shared/components/ConfirmationAlertProvider";
import {
	CheckIcon,
	CopyIcon,
	ExternalLinkIcon,
	Loader2Icon,
	Undo2Icon,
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
		isDirty,
		discardChanges,
	} = state;
	const { confirm } = useConfirmationAlert();

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex items-center gap-3">
					<h1 className="font-serif text-3xl leading-none tracking-tight">
						My Page
					</h1>
					{isDirty && (
						<output className="flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-1 font-medium text-amber-700 text-xs dark:text-amber-400">
							<span className="size-1.5 rounded-full bg-current" />
							Unsaved changes
						</output>
					)}
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<span className="rounded-full border border-border bg-muted px-3 py-1.5 text-foreground/70 text-sm">
						{displayUrl}
					</span>
					<Button
						variant="outline"
						size="sm"
						onClick={onCopyLink}
						disabled={!hasUsername}
					>
						{copied ? (
							<CheckIcon className="size-3.5" />
						) : (
							<CopyIcon className="size-3.5" />
						)}
						{copied ? "Copied!" : "Copy link"}
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={onViewLive}
						disabled={!hasUsername}
					>
						<ExternalLinkIcon className="size-3.5" />
						View live
					</Button>
					{isDirty && (
						<Button
							variant="ghost"
							size="sm"
							disabled={saving}
							onClick={() =>
								confirm({
									title: "Discard changes?",
									message:
										"Your page goes back to its last saved version.",
									confirmLabel: "Discard",
									destructive: true,
									onConfirm: discardChanges,
								})
							}
						>
							<Undo2Icon className="size-3.5" />
							Discard
						</Button>
					)}
					<Button
						size="sm"
						onClick={onSave}
						loading={saving}
						disabled={!isDirty || saving}
					>
						{isDirty ? "Save changes" : "Saved"}
					</Button>
				</div>
			</div>

			{isLoading ? (
				<div className="flex items-center justify-center gap-2 py-24 text-foreground/50 text-sm">
					<Loader2Icon className="size-4 animate-spin" />
					Loading your page…
				</div>
			) : (
				<div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_460px]">
					<div className="flex justify-center">
						<div className="flex w-full max-w-xl flex-col gap-3">
							{children}
						</div>
					</div>
					<PhonePreview blocks={blocks} design={design} />
				</div>
			)}
		</div>
	);
}
