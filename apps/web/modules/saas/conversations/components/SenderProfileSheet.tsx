"use client";

import { Button } from "@repo/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/components/sheet";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
	BanIcon,
	HistoryIcon,
	MailPlusIcon,
	MoreVerticalIcon,
	PencilIcon,
	UndoIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import {
	useBlockSenderMutation,
	useOrganizationQuery,
} from "../lib/conversations-api";
import { BlockSenderDialog, RenameDialog } from "./ConversationDialogs";
import { OrgAvatar } from "./OrgAvatar";

function formatDate(iso: string | null | undefined, withTime = true) {
	if (!iso) {
		return "—";
	}
	return new Date(iso).toLocaleString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
		...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
	});
}

/**
 * Sender details from the conversation header: real data only (stored email
 * headers and the user's own contact edits), plus rename, block / unblock,
 * history and compose.
 */
export function SenderProfileSheet({
	mailboxId,
	organizationId,
	open,
	onClose,
}: {
	mailboxId: string | null;
	organizationId: string;
	open: boolean;
	onClose: () => void;
}) {
	const org = useOrganizationQuery(mailboxId, organizationId);
	const block = useBlockSenderMutation(mailboxId);
	const [renaming, setRenaming] = useState<
		| { kind: "org" }
		| {
				kind: "sender";
				id: string;
				email: string;
				current: string;
				original: string;
		  }
		| null
	>(null);
	const [blocking, setBlocking] = useState<{
		email: string;
		name: string;
	} | null>(null);
	const data = org.data;
	const primary = data?.senders[0];

	return (
		<Sheet open={open} onOpenChange={(o) => !o && onClose()}>
			<SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-md">
				{!data ? (
					<div className="space-y-3 pt-6">
						<Skeleton className="mx-auto size-20 rounded-full" />
						<Skeleton className="mx-auto h-5 w-1/2" />
						<Skeleton className="h-24 w-full" />
					</div>
				) : (
					<>
						<SheetHeader className="items-center gap-2 pt-4 text-center">
							<OrgAvatar
								name={data.name}
								kind={data.kind}
								size="lg"
							/>
							<SheetTitle className="text-xl">
								{data.name}
							</SheetTitle>
							<SheetDescription asChild>
								<div className="space-y-0.5">
									{data.customName && (
										<p className="text-xs">
											Originally “{data.originalName}”
										</p>
									)}
									<p>
										{data.kind === "person"
											? primary?.email
											: data.domain}
									</p>
									<p className="mx-auto w-fit rounded-full bg-muted px-2 py-0.5 text-xs">
										{data.kind === "person"
											? "Person"
											: "Organization"}
									</p>
								</div>
							</SheetDescription>
						</SheetHeader>

						<dl className="grid grid-cols-3 gap-2 rounded-xl border p-3 text-center">
							<div>
								<dt className="text-muted-foreground text-xs">
									Emails
								</dt>
								<dd className="font-semibold">
									{data.emailCount}
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">
									Conversations
								</dt>
								<dd className="font-semibold">
									{data.threadCount}
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">
									Last received
								</dt>
								<dd className="font-semibold text-sm">
									{formatDate(data.lastReceivedAt, false)}
								</dd>
							</div>
						</dl>

						<div className="flex flex-wrap justify-center gap-2">
							<Button
								variant="outline"
								size="sm"
								onClick={() => setRenaming({ kind: "org" })}
							>
								<PencilIcon className="mr-1.5 size-4" />
								Rename contact
							</Button>
							<Button
								variant="outline"
								size="sm"
								onClick={onClose}
							>
								<HistoryIcon className="mr-1.5 size-4" />
								Conversation history
							</Button>
							{primary && (
								<Button size="sm" asChild>
									<Link
										href={`/app/chats/new?to=${encodeURIComponent(primary.email)}`}
									>
										<MailPlusIcon className="mr-1.5 size-4" />
										Compose new email
									</Link>
								</Button>
							)}
						</div>

						<section className="space-y-1">
							<h3 className="font-medium text-sm">
								{data.senders.length === 1
									? "Address"
									: `Addresses (${data.senders.length})`}
							</h3>
							<ul className="divide-y rounded-xl border">
								{data.senders.map((s) => {
									const name =
										s.customName ||
										s.displayName ||
										s.email;
									return (
										<li
											key={s.id}
											className="flex items-center gap-3 p-3"
										>
											<OrgAvatar
												name={name}
												kind="person"
												size="sm"
											/>
											<div className="min-w-0 flex-1">
												<p className="truncate font-medium text-sm">
													{name}
													{s.isBlocked && (
														<span className="ml-2 rounded bg-destructive/10 px-1.5 py-0.5 font-normal text-destructive text-xs">
															Blocked
														</span>
													)}
												</p>
												<p className="truncate text-muted-foreground text-xs">
													{s.email}
												</p>
												<p className="text-muted-foreground text-xs">
													{s.emailCount} email
													{s.emailCount === 1
														? ""
														: "s"}{" "}
													· last{" "}
													{formatDate(s.lastEmailAt)}
												</p>
											</div>
											<DropdownMenu>
												<DropdownMenuTrigger asChild>
													<Button
														variant="ghost"
														size="icon"
														aria-label={`Options for ${s.email}`}
													>
														<MoreVerticalIcon className="size-4" />
													</Button>
												</DropdownMenuTrigger>
												<DropdownMenuContent align="end">
													<DropdownMenuItem
														onSelect={() =>
															setRenaming({
																kind: "sender",
																id: s.id,
																email: s.email,
																current:
																	s.customName ??
																	"",
																original:
																	s.displayName ||
																	s.email,
															})
														}
													>
														<PencilIcon className="mr-2 size-4" />
														Rename
													</DropdownMenuItem>
													<DropdownMenuItem asChild>
														<Link
															href={`/app/chats/new?to=${encodeURIComponent(s.email)}`}
														>
															<MailPlusIcon className="mr-2 size-4" />
															Email this address
														</Link>
													</DropdownMenuItem>
													{s.isBlocked ? (
														<DropdownMenuItem
															onSelect={async () => {
																try {
																	await block.mutateAsync(
																		{
																			email: s.email,
																			block: false,
																		},
																	);
																	toast.success(
																		`Unblocked ${s.email}`,
																	);
																} catch {
																	toast.error(
																		"Couldn't unblock",
																	);
																}
															}}
														>
															<UndoIcon className="mr-2 size-4" />
															Unblock
														</DropdownMenuItem>
													) : (
														<DropdownMenuItem
															className="text-destructive focus:text-destructive"
															onSelect={() =>
																setBlocking({
																	email: s.email,
																	name,
																})
															}
														>
															<BanIcon className="mr-2 size-4" />
															Block
														</DropdownMenuItem>
													)}
												</DropdownMenuContent>
											</DropdownMenu>
										</li>
									);
								})}
							</ul>
						</section>
					</>
				)}
				<RenameDialog
					mailboxId={mailboxId}
					target={
						!data || !renaming
							? null
							: renaming.kind === "org"
								? {
										organizationId: data.id,
										currentName: data.customName ?? "",
										originalName: data.originalName,
										email:
											data.kind === "person"
												? primary?.email
												: undefined,
									}
								: {
										senderId: renaming.id,
										currentName: renaming.current,
										originalName: renaming.original,
										email: renaming.email,
									}
					}
					onClose={() => setRenaming(null)}
				/>
				<BlockSenderDialog
					mailboxId={mailboxId}
					senders={blocking ? [blocking] : null}
					onClose={() => setBlocking(null)}
				/>
			</SheetContent>
		</Sheet>
	);
}
