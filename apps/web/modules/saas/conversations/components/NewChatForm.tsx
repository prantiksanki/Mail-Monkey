"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/components/form";
import { Input } from "@repo/ui/components/input";
import { Textarea } from "@repo/ui/components/textarea";
import { ArrowLeftIcon, PaperclipIcon, SendIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
	formatBytes,
	toAttachmentPayloads,
	validateFiles,
} from "../lib/attachments";
import {
	useActiveMailboxId,
	useSavedContactsQuery,
	useStartChatMutation,
} from "../lib/conversations-api";
import { AiDraftPanel } from "./AiDraftPanel";
import { AttachmentChips } from "./AttachmentChips";

const newChatSchema = z.object({
	to: z.string().trim().email("Enter a valid email address"),
	subject: z.string().trim().min(1, "Add a subject").max(300),
	body: z.string().trim().min(1, "Write a message"),
});

type NewChatValues = z.infer<typeof newChatSchema>;

/** Saved contacts matching what's typed in "To"; picking one fills it. */
function ContactSuggestions({
	value,
	onPick,
}: {
	value: string;
	onPick: (email: string) => void;
}) {
	const typed = value.trim().toLowerCase();
	const exact = useSavedContactsQuery(typed);
	const contacts = exact.data?.pages.flatMap((p) => p.contacts) ?? [];
	const chosen = contacts.find((c) => c.email.toLowerCase() === typed);

	if (chosen) {
		return <p className="font-medium text-sm">To: {chosen.name}</p>;
	}
	if (contacts.length === 0) {
		return null;
	}
	return (
		<ul className="flex flex-col overflow-hidden rounded-xl border">
			{contacts.slice(0, 5).map((c) => (
				<li key={c.id}>
					<button
						type="button"
						onClick={() => onPick(c.email)}
						className="flex w-full items-baseline gap-2 px-3 py-2 text-left text-sm hover:bg-muted/60"
					>
						<span className="font-medium">{c.name}</span>
						<span className="truncate text-muted-foreground text-xs">
							{c.email}
						</span>
					</button>
				</li>
			))}
		</ul>
	);
}

/**
 * Start a conversation with any address — it sends a real email through the
 * connected mailbox, then opens that conversation. Nothing is sent until the
 * user presses Send.
 */
export function NewChatForm() {
	const mailboxId = useActiveMailboxId();
	const router = useRouter();
	const startChat = useStartChatMutation(mailboxId);
	const params = useSearchParams();
	const [files, setFiles] = useState<File[]>([]);
	const fileInput = useRef<HTMLInputElement>(null);
	const form = useForm<NewChatValues>({
		resolver: zodResolver(newChatSchema),
		// "Compose new email" in the sender panel opens this with ?to=.
		defaultValues: { to: params.get("to") ?? "", subject: "", body: "" },
	});

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			const result = await startChat.mutateAsync({
				...values,
				attachments: await toAttachmentPayloads(files),
			});
			toast.success(`Sent to ${values.to}`);
			router.replace(
				result.organizationId
					? `/app/chats/${result.organizationId}`
					: "/app/chats",
			);
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: "Couldn't send the email",
			);
		}
	});

	return (
		<div className="flex h-full flex-col">
			<header className="flex items-center gap-3 border-b bg-card px-3 py-2.5 sm:px-4">
				<Button
					variant="ghost"
					size="icon"
					asChild
					aria-label="Back to chats"
				>
					<Link href="/app/chats">
						<ArrowLeftIcon className="size-5" />
					</Link>
				</Button>
				<h1 className="font-semibold text-lg">New chat</h1>
			</header>
			<div className="flex-1 overflow-y-auto bg-muted/30 px-4 py-6">
				<Form {...form}>
					<form
						onSubmit={onSubmit}
						className="mx-auto flex max-w-2xl flex-col gap-4 rounded-2xl border bg-card p-4 sm:p-6"
					>
						<FormField
							control={form.control}
							name="to"
							render={({ field }) => (
								<FormItem>
									<FormLabel>To</FormLabel>
									<FormControl>
										<Input
											inputMode="email"
											autoComplete="off"
											placeholder="Name or email address"
											autoFocus
											{...field}
										/>
									</FormControl>
									<FormMessage />
									<ContactSuggestions
										value={field.value}
										onPick={(email) =>
											form.setValue("to", email, {
												shouldValidate: true,
											})
										}
									/>
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="subject"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Subject</FormLabel>
									<FormControl>
										<Input
											placeholder="What's it about?"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="body"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Message</FormLabel>
									<FormControl>
										<Textarea
											rows={8}
											placeholder="Type your message"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<div className="flex flex-col gap-2">
							<input
								ref={fileInput}
								type="file"
								multiple
								className="hidden"
								onChange={(e) => {
									const next = [
										...files,
										...Array.from(e.target.files ?? []),
									];
									e.target.value = "";
									const problem = validateFiles(next);
									if (problem) {
										toast.error(problem);
										return;
									}
									setFiles(next);
								}}
							/>
							<div className="flex items-center justify-between">
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => fileInput.current?.click()}
								>
									<PaperclipIcon className="mr-1.5 size-4" />
									{files.length
										? "Add more files"
										: "Attach files"}
								</Button>
								{files.length > 0 && (
									<span className="text-muted-foreground text-xs">
										{formatBytes(
											files.reduce(
												(n, f) => n + f.size,
												0,
											),
										)}
									</span>
								)}
							</div>
							<AttachmentChips
								files={files}
								onRemove={(i) =>
									setFiles(files.filter((_, j) => j !== i))
								}
							/>
						</div>
						<AiDraftPanel
							getFields={() => form.getValues()}
							onDraft={(draft) => {
								if (draft.subject) {
									form.setValue("subject", draft.subject, {
										shouldValidate: true,
									});
								}
								form.setValue("body", draft.body, {
									shouldValidate: true,
								});
							}}
						/>
						<Button
							type="submit"
							className="self-end"
							loading={startChat.isPending}
							disabled={!mailboxId}
						>
							<SendIcon className="mr-2 size-4" />
							Send
						</Button>
					</form>
				</Form>
			</div>
		</div>
	);
}
