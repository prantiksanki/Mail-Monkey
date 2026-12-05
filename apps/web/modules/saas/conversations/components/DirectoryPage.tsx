"use client";

import { Button } from "@repo/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@repo/ui/components/tabs";
import {
	BanIcon,
	BookUserIcon,
	MoreVerticalIcon,
	PencilIcon,
	SearchIcon,
	UndoIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
	useActiveMailboxId,
	useBlockedSendersQuery,
	useBlockSenderMutation,
	useConversationsQuery,
	useInfiniteScrollTrigger,
	useSendersQuery,
} from "../lib/conversations-api";
import { BlockSenderDialog, RenameDialog } from "./ConversationDialogs";
import { OrgAvatar } from "./OrgAvatar";
import { SavedContacts } from "./SavedContacts";

const VIEWS = ["saved", "organizations", "senders", "blocked"] as const;

/**
 * Email directory: organizations (grouped by verified domain; personal
 * addresses stay separate), every unique sender address, and blocked senders.
 */
export function DirectoryPage() {
	const mailboxId = useActiveMailboxId();
	const router = useRouter();
	const params = useSearchParams();
	const requested = params.get("view");
	const view = VIEWS.find((v) => v === requested) ?? "organizations";
	const [query, setQuery] = useState("");
	const [search, setSearch] = useState("");
	useEffect(() => {
		const t = setTimeout(() => setSearch(query.trim()), 300);
		return () => clearTimeout(t);
	}, [query]);

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
			<div>
				<h1 className="font-semibold text-2xl tracking-tight">
					Directory
				</h1>
				<p className="text-muted-foreground text-sm">
					Everyone you exchange email with, grouped by organization.
				</p>
			</div>
			<div className="relative">
				<SearchIcon className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 size-4 text-muted-foreground" />
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search by name, domain or address"
					className="h-11 rounded-full pl-9"
					aria-label="Search the directory"
				/>
			</div>
			<Tabs
				value={view}
				onValueChange={(v) =>
					router.replace(
						v === "organizations"
							? "/app/directory"
							: `/app/directory?view=${v}`,
					)
				}
			>
				<TabsList>
					<TabsTrigger value="saved">Saved</TabsTrigger>
					<TabsTrigger value="organizations">
						Organizations
					</TabsTrigger>
					<TabsTrigger value="senders">Senders</TabsTrigger>
					<TabsTrigger value="blocked">Blocked</TabsTrigger>
				</TabsList>
				<TabsContent value="saved">
					<SavedContacts search={search} />
				</TabsContent>
				<TabsContent value="organizations">
					<Organizations mailboxId={mailboxId} search={search} />
				</TabsContent>
				<TabsContent value="senders">
					<Senders mailboxId={mailboxId} search={search} />
				</TabsContent>
				<TabsContent value="blocked">
					<Blocked mailboxId={mailboxId} />
				</TabsContent>
			</Tabs>
		</div>
	);
}

function Organizations({
	mailboxId,
	search,
}: {
	mailboxId: string | null;
	search: string;
}) {
	const query = useConversationsQuery(mailboxId, search);
	const items = query.data?.pages.flatMap((p) => p.conversations) ?? [];
	if (query.isLoading || !mailboxId) {
		return <RowsSkeleton />;
	}
	if (items.length === 0) {
		return <Empty search={search} />;
	}
	return (
		<>
			<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
				{items.map((o) => (
					<li key={o.organizationId}>
						<Link
							href={`/app/chats/${o.organizationId}`}
							className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60"
						>
							<OrgAvatar name={o.name} kind={o.kind} size="sm" />
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">{o.name}</p>
								<p className="truncate text-muted-foreground text-xs">
									{o.kind === "person" ? "Person" : o.domain}
								</p>
							</div>
							<span className="shrink-0 text-muted-foreground text-xs">
								{o.totalCount} email
								{o.totalCount === 1 ? "" : "s"}
							</span>
						</Link>
					</li>
				))}
			</ul>
			<AutoLoadMore query={query} />
		</>
	);
}

function Senders({
	mailboxId,
	search,
}: {
	mailboxId: string | null;
	search: string;
}) {
	const query = useSendersQuery(mailboxId, search);
	const items = query.data?.pages.flatMap((p) => p.senders) ?? [];
	const block = useBlockSenderMutation(mailboxId);
	const [renaming, setRenaming] = useState<(typeof items)[number] | null>(
		null,
	);
	const [blocking, setBlocking] = useState<(typeof items)[number] | null>(
		null,
	);
	if (query.isLoading || !mailboxId) {
		return <RowsSkeleton />;
	}
	if (items.length === 0) {
		return <Empty search={search} />;
	}
	return (
		<>
			<p className="mb-2 text-muted-foreground text-xs">
				{query.data?.pages[0]?.total ?? items.length} unique addresses
			</p>
			<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
				{items.map((s) => {
					const name = s.customName || s.displayName || s.email;
					return (
						<li key={s.id} className="flex items-center">
							<Link
								href={`/app/chats/${s.organization.id}`}
								className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 hover:bg-muted/60"
							>
								<OrgAvatar
									name={name}
									kind="person"
									size="sm"
								/>
								<div className="min-w-0 flex-1">
									<p className="truncate font-medium">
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
								</div>
								<span className="hidden shrink-0 text-muted-foreground text-xs sm:inline">
									{s.organization.kind === "organization"
										? s.organization.name
										: ""}
								</span>
								<span className="shrink-0 text-muted-foreground text-xs">
									{s.emailCount}
								</span>
							</Link>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										variant="ghost"
										size="icon"
										className="mx-1 shrink-0"
										aria-label={`Options for ${s.email}`}
									>
										<MoreVerticalIcon className="size-4" />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuItem
										onSelect={() => setRenaming(s)}
									>
										<PencilIcon className="mr-2 size-4" />
										Rename
									</DropdownMenuItem>
									{s.isBlocked ? (
										<DropdownMenuItem
											onSelect={async () => {
												try {
													await block.mutateAsync({
														email: s.email,
														block: false,
													});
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
											onSelect={() => setBlocking(s)}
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
			<AutoLoadMore query={query} />
			<RenameDialog
				mailboxId={mailboxId}
				target={
					renaming
						? {
								senderId: renaming.id,
								currentName: renaming.customName ?? "",
								originalName:
									renaming.displayName || renaming.email,
								email: renaming.email,
							}
						: null
				}
				onClose={() => setRenaming(null)}
			/>
			<BlockSenderDialog
				mailboxId={mailboxId}
				senders={
					blocking
						? [
								{
									email: blocking.email,
									name:
										blocking.customName ||
										blocking.displayName ||
										"",
								},
							]
						: null
				}
				onClose={() => setBlocking(null)}
			/>
		</>
	);
}

function Blocked({ mailboxId }: { mailboxId: string | null }) {
	const query = useBlockedSendersQuery(mailboxId);
	const block = useBlockSenderMutation(mailboxId);
	const items = query.data?.blocked ?? [];
	if (query.isLoading || !mailboxId) {
		return <RowsSkeleton />;
	}
	if (items.length === 0) {
		return (
			<div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-10 text-center">
				<BanIcon className="size-8 text-muted-foreground" />
				<p className="font-medium">No blocked senders</p>
				<p className="text-muted-foreground text-sm">
					Block a sender from a conversation's ⋮ menu.
				</p>
			</div>
		);
	}
	return (
		<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
			{items.map((b) => (
				<li key={b.email} className="flex items-center gap-3 px-4 py-3">
					<BanIcon className="size-4 shrink-0 text-destructive" />
					<div className="min-w-0 flex-1">
						<p className="truncate font-medium">{b.email}</p>
						<p className="text-muted-foreground text-xs">
							Blocked {new Date(b.blockedAt).toLocaleDateString()}
						</p>
					</div>
					<Button
						variant="outline"
						size="sm"
						disabled={block.isPending}
						onClick={async () => {
							try {
								await block.mutateAsync({
									email: b.email,
									block: false,
								});
								toast.success(`Unblocked ${b.email}`);
							} catch {
								toast.error("Couldn't unblock");
							}
						}}
					>
						Unblock
					</Button>
				</li>
			))}
		</ul>
	);
}

/** Loads the next page when scrolled into view (no "Load more" button). */
function AutoLoadMore({
	query,
}: {
	query: {
		hasNextPage: boolean;
		isFetchingNextPage: boolean;
		isFetchNextPageError: boolean;
		fetchNextPage: () => unknown;
	};
}) {
	const ref = useInfiniteScrollTrigger(() => {
		if (query.hasNextPage && !query.isFetchingNextPage) {
			query.fetchNextPage();
		}
	}, query.hasNextPage);
	return (
		<div ref={ref} className="flex justify-center py-3">
			{query.isFetchingNextPage && (
				<Spinner className="size-5 text-muted-foreground" />
			)}
			{query.isFetchNextPageError && (
				<Button
					variant="link"
					size="sm"
					onClick={() => query.fetchNextPage()}
				>
					Couldn't load more — retry
				</Button>
			)}
		</div>
	);
}

function Empty({ search }: { search: string }) {
	return (
		<div className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-10 text-center">
			<BookUserIcon className="size-8 text-muted-foreground" />
			<p className="font-medium">
				{search ? "No matches" : "Your directory is empty"}
			</p>
			<p className="text-muted-foreground text-sm">
				{search
					? "Try another search."
					: "Senders appear here as your email syncs."}
			</p>
		</div>
	);
}

function RowsSkeleton() {
	return (
		<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
			{Array.from({ length: 6 }, (_, i) => (
				<li key={i} className="flex items-center gap-3 px-4 py-3">
					<Skeleton className="size-8 rounded-full" />
					<Skeleton className="h-4 w-1/2" />
				</li>
			))}
		</ul>
	);
}
