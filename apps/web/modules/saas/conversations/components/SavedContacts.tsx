"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/components/dialog";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "@repo/ui/components/form";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { BookUserIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
	type SavedContact,
	useDeleteSavedContactMutation,
	useInfiniteScrollTrigger,
	useSaveContactMutation,
	useSavedContactsQuery,
} from "../lib/conversations-api";
import { OrgAvatar } from "./OrgAvatar";

const contactSchema = z.object({
	name: z.string().trim().min(1, "Enter a name").max(120),
	email: z.string().trim().email("Enter a valid email address"),
});

type ContactValues = z.infer<typeof contactSchema>;

/**
 * The user's own address book. The assistant looks names up here first
 * ("send mail to Sanyam Goyal"), then in past emails.
 */
export function SavedContacts({ search }: { search: string }) {
	const query = useSavedContactsQuery(search);
	const remove = useDeleteSavedContactMutation();
	const [editing, setEditing] = useState<SavedContact | "new" | null>(null);
	const items = query.data?.pages.flatMap((p) => p.contacts) ?? [];
	const loadMoreRef = useInfiniteScrollTrigger(() => {
		if (query.hasNextPage && !query.isFetchingNextPage) {
			query.fetchNextPage();
		}
	}, !!query.hasNextPage);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-center justify-between gap-2">
				<p className="text-muted-foreground text-xs">
					Saved names are used by the voice and chat assistant to find
					who you mean.
				</p>
				<Button size="sm" onClick={() => setEditing("new")}>
					<PlusIcon className="mr-1.5 size-4" />
					Add contact
				</Button>
			</div>
			{query.isLoading ? (
				<Skeleton className="h-32 rounded-2xl" />
			) : items.length === 0 ? (
				<div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-10 text-center">
					<BookUserIcon className="size-8 text-muted-foreground" />
					<p className="font-medium">
						{search ? "No matches" : "No saved contacts yet"}
					</p>
					<p className="text-muted-foreground text-sm">
						Add someone's name and email so you can say "send mail
						to …".
					</p>
				</div>
			) : (
				<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
					{items.map((c) => (
						<li
							key={c.id}
							className="flex items-center gap-3 py-2.5 pr-2 pl-4"
						>
							<OrgAvatar name={c.name} kind="person" size="sm" />
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">{c.name}</p>
								<p className="truncate text-muted-foreground text-xs">
									{c.email}
								</p>
							</div>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Edit ${c.name}`}
								onClick={() => setEditing(c)}
							>
								<PencilIcon className="size-4" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								aria-label={`Delete ${c.name}`}
								disabled={remove.isPending}
								onClick={async () => {
									try {
										await remove.mutateAsync(c.id);
										toast.success(`Removed ${c.name}`);
									} catch {
										toast.error(
											"Couldn't remove the contact",
										);
									}
								}}
							>
								<Trash2Icon className="size-4" />
							</Button>
						</li>
					))}
				</ul>
			)}
			<div ref={loadMoreRef} className="h-2" />
			<ContactDialog contact={editing} onClose={() => setEditing(null)} />
		</div>
	);
}

function ContactDialog({
	contact,
	onClose,
}: {
	contact: SavedContact | "new" | null;
	onClose: () => void;
}) {
	const save = useSaveContactMutation();
	const existing = contact && contact !== "new" ? contact : null;
	const form = useForm<ContactValues>({
		resolver: zodResolver(contactSchema),
		defaultValues: { name: "", email: "" },
	});

	useEffect(() => {
		form.reset({
			name: existing?.name ?? "",
			email: existing?.email ?? "",
		});
	}, [existing, form]);

	const onSubmit = form.handleSubmit(async (values) => {
		try {
			await save.mutateAsync({ id: existing?.id, ...values });
			toast.success(existing ? "Contact updated" : "Contact saved");
			onClose();
		} catch (error) {
			toast.error(
				error instanceof Error
					? error.message
					: "Couldn't save the contact",
			);
		}
	});

	return (
		<Dialog open={!!contact} onOpenChange={(open) => !open && onClose()}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{existing ? "Edit contact" : "Add contact"}
					</DialogTitle>
					<DialogDescription>
						A name and email the assistant can use when you ask it
						to write to someone.
					</DialogDescription>
				</DialogHeader>
				<Form {...form}>
					<form onSubmit={onSubmit} className="flex flex-col gap-3">
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Name</FormLabel>
									<FormControl>
										<Input
											autoFocus
											placeholder="Sanyam Goyal"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Email</FormLabel>
									<FormControl>
										<Input
											type="email"
											placeholder="name@example.com"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<DialogFooter>
							<Button type="submit" loading={save.isPending}>
								Save
							</Button>
						</DialogFooter>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
