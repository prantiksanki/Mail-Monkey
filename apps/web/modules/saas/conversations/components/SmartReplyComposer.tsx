"use client";

import { cn } from "@repo/ui";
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
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import { SendIcon, SparklesIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import type { ConversationMessage } from "../lib/conversations-api";
import {
	useReplyMutation,
	useSmartRepliesMutation,
} from "../lib/conversations-api";

interface ReplyOption {
	style: string;
	label: string;
	body: string;
}

/**
 * Bottom composer: a short instruction becomes 3–4 AI reply options. The
 * user picks one, can edit it, and must confirm before it is sent — in the
 * original thread of the email being replied to.
 */
export function SmartReplyComposer({
	mailboxId,
	target,
	onClearTarget,
}: {
	mailboxId: string | null;
	/** The received email being replied to. */
	target: ConversationMessage | null;
	onClearTarget?: () => void;
}) {
	const [instruction, setInstruction] = useState("");
	const [options, setOptions] = useState<ReplyOption[] | null>(null);
	const [selected, setSelected] = useState<number | null>(null);
	const [draft, setDraft] = useState("");
	const [confirming, setConfirming] = useState(false);
	const generate = useSmartRepliesMutation(mailboxId);
	const reply = useReplyMutation(mailboxId);

	const reset = () => {
		setOptions(null);
		setSelected(null);
		setDraft("");
		setInstruction("");
	};

	const onGenerate = () => {
		if (!target || !instruction.trim()) {
			return;
		}
		generate.mutate(
			{ messageId: target.id, instruction: instruction.trim() },
			{
				onSuccess: (res) => {
					setOptions(res.options);
					setSelected(null);
					setDraft("");
				},
				onError: (err) =>
					toast.error(
						err instanceof Error
							? err.message
							: "Could not generate replies",
					),
			},
		);
	};

	const onSend = () => {
		if (!target || !draft.trim()) {
			return;
		}
		reply.mutate(
			{ messageId: target.id, body: draft.trim() },
			{
				onSuccess: () => {
					toast.success("Reply sent");
					setConfirming(false);
					reset();
				},
				onError: (err) => {
					setConfirming(false);
					toast.error(
						err instanceof Error
							? err.message
							: "Could not send the reply",
					);
				},
			},
		);
	};

	if (!target) {
		return (
			<div className="border-t bg-card px-4 py-3 text-center text-muted-foreground text-sm">
				There's nothing to reply to in this conversation yet.
			</div>
		);
	}

	const recipient = target.fromEmail || target.from;

	return (
		<div className="space-y-3 border-t bg-card px-3 py-3 sm:px-4">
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
				<div className="max-h-[45vh] space-y-2 overflow-y-auto">
					<p className="font-medium text-xs uppercase tracking-wide text-muted-foreground">
						Choose a reply
					</p>
					<div className="grid gap-2 sm:grid-cols-2">
						{options.map((option, i) => (
							<button
								key={option.style}
								type="button"
								onClick={() => {
									setSelected(i);
									setDraft(option.body);
								}}
								className={cn(
									"rounded-xl border p-3 text-left text-sm transition-colors hover:border-primary/60",
									selected === i &&
										"border-primary bg-primary/5 ring-1 ring-primary",
								)}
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
					{selected !== null && (
						<div className="space-y-2">
							<Textarea
								value={draft}
								onChange={(e) => setDraft(e.target.value)}
								rows={6}
								aria-label="Edit the reply before sending"
							/>
							<div className="flex justify-end gap-2">
								<Button variant="ghost" onClick={reset}>
									Discard
								</Button>
								<Button
									onClick={() => setConfirming(true)}
									disabled={!draft.trim()}
								>
									<SendIcon className="mr-1.5 size-4" />
									Send
								</Button>
							</div>
						</div>
					)}
				</div>
			)}

			<form
				className="flex items-center gap-2"
				onSubmit={(e) => {
					e.preventDefault();
					onGenerate();
				}}
			>
				<Input
					value={instruction}
					onChange={(e) => setInstruction(e.target.value)}
					placeholder="Tell the AI what to reply, e.g. “I'm available tomorrow”"
					className="h-11 rounded-full"
					aria-label="Reply instruction"
					maxLength={1000}
				/>
				<Button
					type="submit"
					className="h-11 shrink-0 rounded-full"
					loading={generate.isPending}
					disabled={!instruction.trim()}
				>
					<SparklesIcon className="mr-1.5 size-4" />
					<span className="hidden sm:inline">Generate replies</span>
					<span className="sm:hidden">Generate</span>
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
								<p className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-foreground text-sm">
									{draft}
								</p>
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
							{reply.isPending ? "Sending…" : "Send reply"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
}
