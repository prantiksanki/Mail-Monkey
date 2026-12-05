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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
	useBlockSenderMutation,
	useForwardMutation,
	useRenameConversationMutation,
	useRenameSenderMutation,
} from "../lib/conversations-api";

const emailSchema = z.string().trim().email();

/**
 * Rename a conversation (organizationId) or one sender (senderId). Only the
 * name shown in Mail Monkey changes; the email address stays as it is.
 */
export function RenameDialog({
	mailboxId,
	target,
	onClose,
}: {
	mailboxId: string | null;
	target: {
		organizationId?: string;
		senderId?: string;
		currentName: string;
		originalName: string;
		email?: string;
	} | null;
	onClose: () => void;
}) {
	const [name, setName] = useState("");
	const renameConversation = useRenameConversationMutation(mailboxId);
	const renameSender = useRenameSenderMutation(mailboxId);
	const pending = renameConversation.isPending || renameSender.isPending;

	useEffect(() => {
		setName(target?.currentName ?? "");
	}, [target]);

	const save = async (value: string) => {
		if (!target) {
			return;
		}
		try {
			if (target.senderId) {
				await renameSender.mutateAsync({
					senderId: target.senderId,
					name: value,
				});
			} else if (target.organizationId) {
				await renameConversation.mutateAsync({
					organizationId: target.organizationId,
					name: value,
				});
			}
			toast.success(value ? "Name saved" : "Original name restored");
			onClose();
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: "Couldn't save the name",
			);
		}
	};

	return (
		<Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Rename contact</DialogTitle>
					<DialogDescription>
						Only changes how it appears in Mail Monkey
						{target?.email
							? ` — ${target.email} stays the same.`
							: "."}
					</DialogDescription>
				</DialogHeader>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						save(name.trim());
					}}
					className="flex flex-col gap-2"
				>
					<Label htmlFor="contact-name">Display name</Label>
					<Input
						id="contact-name"
						value={name}
						maxLength={80}
						autoFocus
						placeholder={target?.originalName}
						onChange={(e) => setName(e.target.value)}
					/>
					<DialogFooter className="mt-2 gap-2 sm:justify-between">
						<Button
							type="button"
							variant="ghost"
							disabled={pending}
							onClick={() => save("")}
						>
							Use original name
						</Button>
						<Button type="submit" loading={pending}>
							Save
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}

/** Confirm before blocking — never a one-tap action. */
export function BlockSenderDialog({
	mailboxId,
	senders,
	onClose,
	onBlocked,
}: {
	mailboxId: string | null;
	/** Addresses in this conversation; the first is preselected. */
	senders: { email: string; name: string }[] | null;
	onClose: () => void;
	onBlocked?: () => void;
}) {
	const [email, setEmail] = useState("");
	const block = useBlockSenderMutation(mailboxId);

	useEffect(() => {
		setEmail(senders?.[0]?.email ?? "");
	}, [senders]);

	return (
		<AlertDialog
			open={!!senders}
			onOpenChange={(open) => !open && onClose()}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						Block {email || "sender"}?
					</AlertDialogTitle>
					<AlertDialogDescription asChild>
						<div className="space-y-2">
							<p>
								Their conversations disappear from your chats
								and new mail from this address goes to Spam in
								your mailbox. Existing emails are kept. You can
								unblock any time from Blocked senders.
							</p>
						</div>
					</AlertDialogDescription>
				</AlertDialogHeader>
				{senders && senders.length > 1 && (
					<fieldset className="space-y-1.5">
						<legend className="mb-1 font-medium text-sm">
							Which address?
						</legend>
						{senders.map((s) => (
							<label
								key={s.email}
								className="flex cursor-pointer items-center gap-2 text-sm"
							>
								<input
									type="radio"
									name="block-sender"
									value={s.email}
									checked={email === s.email}
									onChange={() => setEmail(s.email)}
								/>
								<span className="truncate">
									{s.name && s.name !== s.email
										? `${s.name} — ${s.email}`
										: s.email}
								</span>
							</label>
						))}
					</fieldset>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction
						className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
						disabled={!email || block.isPending}
						onClick={async (e) => {
							e.preventDefault();
							try {
								await block.mutateAsync({ email, block: true });
								toast.success(`Blocked ${email}`);
								onClose();
								onBlocked?.();
							} catch (error) {
								toast.error(
									error instanceof Error
										? error.message
										: "Couldn't block the sender",
								);
							}
						}}
					>
						Block
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

/** Forward an email; nothing is sent until the user presses Forward. */
export function ForwardDialog({
	mailboxId,
	message,
	onClose,
}: {
	mailboxId: string | null;
	message: { id: string; subject: string } | null;
	onClose: () => void;
}) {
	const [to, setTo] = useState("");
	const [note, setNote] = useState("");
	const [error, setError] = useState<string | null>(null);
	const forward = useForwardMutation(mailboxId);

	useEffect(() => {
		if (message) {
			setTo("");
			setNote("");
			setError(null);
		}
	}, [message]);

	return (
		<Dialog open={!!message} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Forward email</DialogTitle>
					<DialogDescription className="line-clamp-1">
						{message?.subject || "(no subject)"}
					</DialogDescription>
				</DialogHeader>
				<form
					className="flex flex-col gap-3"
					onSubmit={async (e) => {
						e.preventDefault();
						const parsed = emailSchema.safeParse(to);
						if (!parsed.success) {
							setError("Enter a valid email address");
							return;
						}
						if (!message) {
							return;
						}
						try {
							await forward.mutateAsync({
								messageId: message.id,
								to: parsed.data,
								note: note.trim() || undefined,
							});
							toast.success(`Forwarded to ${parsed.data}`);
							onClose();
						} catch (err) {
							toast.error(
								err instanceof Error
									? err.message
									: "Couldn't forward",
							);
						}
					}}
				>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="forward-to">To</Label>
						<Input
							id="forward-to"
							type="email"
							autoFocus
							value={to}
							placeholder="name@example.com"
							onChange={(e) => {
								setTo(e.target.value);
								setError(null);
							}}
						/>
						{error && (
							<p className="text-destructive text-sm">{error}</p>
						)}
					</div>
					<div className="flex flex-col gap-1.5">
						<Label htmlFor="forward-note">Note (optional)</Label>
						<Textarea
							id="forward-note"
							rows={3}
							value={note}
							onChange={(e) => setNote(e.target.value)}
						/>
					</div>
					<DialogFooter>
						<Button type="submit" loading={forward.isPending}>
							Forward
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
