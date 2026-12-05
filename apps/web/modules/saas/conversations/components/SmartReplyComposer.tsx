"use client";

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import { Textarea } from "@repo/ui/components/textarea";
import {
	Loader2Icon,
	PaperclipIcon,
	SendIcon,
	SparklesIcon,
	XIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
	formatBytes,
	toAttachmentPayloads,
	validateFiles,
} from "../lib/attachments";
import type { ConversationMessage } from "../lib/conversations-api";
import {
	useReplyMutation,
	useSmartRepliesMutation,
} from "../lib/conversations-api";
import { AttachmentChips } from "./AttachmentChips";

interface ReplyOption {
	style: string;
	label: string;
	body: string;
}

/**
 * WhatsApp-style composer at the bottom of a conversation:
 *   📎 attach files · type a reply (✨ drafts AI replies) · send.
 * Picking an AI draft fills the box so it can be edited. Every send asks for
 * confirmation and goes to the original email's thread, with attachments as
 * real email attachments. Choosing Reply on a message bumps `draftRequest`,
 * which drafts AI replies for it right away.
 */
export function SmartReplyComposer({
	mailboxId,
	target,
	onClearTarget,
	draftRequest = 0,
}: {
	mailboxId: string | null;
	/** The received email being replied to. */
	target: ConversationMessage | null;
	onClearTarget?: () => void;
	/** Changes whenever the user asks for AI replies to `target`. */
	draftRequest?: number;
}) {
	const [text, setText] = useState("");
	const [files, setFiles] = useState<File[]>([]);
	const [options, setOptions] = useState<ReplyOption[] | null>(null);
	const [confirming, setConfirming] = useState(false);
	const fileInput = useRef<HTMLInputElement>(null);
	const generate = useSmartRepliesMutation(mailboxId);
	const reply = useReplyMutation(mailboxId);

	// Reply on a message → draft replies for it right away.
	const lastDraftRequest = useRef(draftRequest);
	useEffect(() => {
		if (draftRequest !== lastDraftRequest.current && target) {
			lastDraftRequest.current = draftRequest;
			onGenerate();
		}
	});

	const onGenerate = () => {
		if (!target) {
			return;
		}
		generate.mutate(
			{ messageId: target.id, instruction: text.trim() },
			{
				onSuccess: (res) => setOptions(res.options),
				onError: (err) =>
					toast.error(
						err instanceof Error
							? err.message
							: "Could not generate replies",
					),
			},
		);
	};

	const addFiles = (picked: FileList | null) => {
		if (!picked?.length) {
			return;
		}
		const next = [...files, ...Array.from(picked)];
		const problem = validateFiles(next);
		if (problem) {
			toast.error(problem);
			return;
		}
		setFiles(next);
	};

	const onSend = async () => {
		if (!target || (!text.trim() && files.length === 0)) {
			return;
		}
		try {
			const attachments = await toAttachmentPayloads(files);
			await reply.mutateAsync({
				messageId: target.id,
				body: text.trim(),
				attachments,
			});
			toast.success("Reply sent");
			setText("");
			setFiles([]);
			setOptions(null);
		} catch (err) {
			toast.error(
				err instanceof Error ? err.message : "Could not send the reply",
			);
		} finally {
			setConfirming(false);
		}
	};

	if (!target) {
		return (
			<div className="border-t bg-card px-4 py-3 text-center text-muted-foreground text-sm">
				There's nothing to reply to in this conversation yet.
			</div>
		);
	}

	const recipient = target.fromEmail || target.from;
	const canSend = !reply.isPending && (!!text.trim() || files.length > 0);

	return (
		<div className="space-y-2 border-t bg-card px-3 py-3 sm:px-4">
			<div className="flex items-center gap-2 text-muted-foreground text-xs">
				<span className="truncate">
					Replying to{" "}
					<span className="font-medium text-foreground">
						{target.subject || "(no subject)"}
					</span>
				</span>
				{onClearTarget && (
					<button
						type="button"
						onClick={onClearTarget}
						className="rounded p-0.5 hover:bg-muted"
						aria-label="Reply to the latest email instead"
					>
						<XIcon className="size-3.5" />
					</button>
				)}
			</div>

			{options && (
				<div className="max-h-[40vh] space-y-2 overflow-y-auto">
					<div className="flex items-center justify-between">
						<p className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
							Choose a reply — you can edit it
						</p>
						<button
							type="button"
							onClick={() => setOptions(null)}
							className="rounded p-0.5 text-muted-foreground hover:bg-muted"
							aria-label="Close AI replies"
						>
							<XIcon className="size-3.5" />
						</button>
					</div>
					<div className="grid gap-2 sm:grid-cols-2">
						{options.map((option) => (
							<button
								key={option.style}
								type="button"
								onClick={() => {
									setText(option.body);
									setOptions(null);
								}}
								className="rounded-xl border p-3 text-left text-sm transition-colors hover:border-primary/60 hover:bg-primary/5"
							>
								<span className="mb-1 block font-semibold text-primary text-xs">
									{option.label}
								</span>
								<span className="line-clamp-4 whitespace-pre-wrap">
									{option.body}
								</span>
							</button>
						))}
					</div>
				</div>
			)}

			<AttachmentChips
				files={files}
				onRemove={(i) => setFiles(files.filter((_, j) => j !== i))}
			/>

			<form
				className="flex items-end gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					if (canSend) {
						setConfirming(true);
					}
				}}
			>
				<input
					ref={fileInput}
					type="file"
					multiple
					className="hidden"
					onChange={(e) => {
						addFiles(e.target.files);
						e.target.value = "";
					}}
				/>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-11 shrink-0 rounded-full"
					aria-label="Attach files"
					disabled={reply.isPending}
					onClick={() => fileInput.current?.click()}
				>
					<PaperclipIcon className="size-5" />
				</Button>
				<div className="relative flex-1">
					<Textarea
						value={text}
						onChange={(e) => setText(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								if (canSend) {
									setConfirming(true);
								}
							}
						}}
						placeholder="Reply…"
						rows={1}
						className="max-h-40 min-h-11 resize-none rounded-3xl py-3 pr-11"
						aria-label="Reply"
						maxLength={20000}
					/>
					<button
						type="button"
						onClick={onGenerate}
						disabled={generate.isPending}
						className="absolute right-2 bottom-2 rounded-full p-1.5 text-primary hover:bg-primary/10 disabled:opacity-60"
						aria-label="AI reply drafts"
						title="AI reply drafts"
					>
						{generate.isPending ? (
							<Loader2Icon className="size-4 animate-spin" />
						) : (
							<SparklesIcon className="size-4" />
						)}
					</button>
				</div>
				<Button
					type="submit"
					size="icon"
					className="size-11 shrink-0 rounded-full"
					aria-label="Send"
					disabled={!canSend}
				>
					<SendIcon className="size-5" />
				</Button>
			</form>

			<AlertDialog open={confirming} onOpenChange={setConfirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Send this reply?</AlertDialogTitle>
						<AlertDialogDescription asChild>
							<div className="space-y-2">
								<p>
									To{" "}
									<span className="font-medium text-foreground">
										{recipient}
									</span>
									, in the thread “
									{target.subject || "(no subject)"}”.
								</p>
								{text.trim() && (
									<p className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-foreground text-sm">
										{text.trim()}
									</p>
								)}
								{files.length > 0 && (
									<ul className="space-y-0.5 text-sm">
										{files.map((f) => (
											<li key={`${f.name}-${f.size}`}>
												📎 {f.name} (
												{formatBytes(f.size)})
											</li>
										))}
									</ul>
								)}
							</div>
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={reply.isPending}>
							Cancel
						</AlertDialogCancel>
						<AlertDialogAction
							onClick={(e) => {
								e.preventDefault();
								onSend();
							}}
							disabled={reply.isPending}
						>
							{reply.isPending
								? files.length > 0
									? "Uploading and sending…"
									: "Sending…"
								: "Send reply"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
