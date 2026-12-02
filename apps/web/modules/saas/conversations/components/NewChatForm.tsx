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
import { ArrowLeftIcon, SendIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
	useActiveMailboxId,
	useStartChatMutation,
} from "../lib/conversations-api";

const newChatSchema = z.object({
	to: z.string().trim().email("Enter a valid email address"),
	subject: z.string().trim().min(1, "Add a subject").max(300),
	body: z.string().trim().min(1, "Write a message"),
});

type NewChatValues = z.infer<typeof newChatSchema>;

/**
 * Start a conversation with any address — it sends a real email through the
 * connected mailbox, then opens that conversation. Nothing is sent until the
 * user presses Send.
 */
export function NewChatForm() {
	const mailboxId = useActiveMailboxId();
	const router = useRouter();
	const startChat = useStartChatMutation(mailboxId);
	const form = useForm<NewChatValues>({
		resolver: zodResolver(newChatSchema),
		defaultValues: { to: "", subject: "", body: "" },
	});

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			const result = await startChat.mutateAsync(values);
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
											type="email"
											autoComplete="email"
											placeholder="name@example.com"
											autoFocus
											{...field}
										/>
									</FormControl>
									<FormMessage />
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
