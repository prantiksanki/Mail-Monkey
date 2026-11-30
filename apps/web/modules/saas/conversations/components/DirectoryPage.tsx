"use client";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@repo/ui/components/tabs";
import { BookUserIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
	useActiveMailboxId,
	useConversationsQuery,
	useSendersQuery,
} from "../lib/conversations-api";
import { OrgAvatar } from "./OrgAvatar";

/**
 * Email directory: organizations (grouped by verified domain; personal
 * addresses stay separate) and every unique sender address.
 */
export function DirectoryPage() {
	const mailboxId = useActiveMailboxId();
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
			<Tabs defaultValue="organizations">
				<TabsList>
					<TabsTrigger value="organizations">
						Organizations
					</TabsTrigger>
					<TabsTrigger value="senders">Senders</TabsTrigger>
				</TabsList>
				<TabsContent value="organizations">
					<Organizations mailboxId={mailboxId} search={search} />
				</TabsContent>
				<TabsContent value="senders">
					<Senders mailboxId={mailboxId} search={search} />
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
			{query.hasNextPage && (
				<Button
					variant="outline"
					className="mt-3"
					onClick={() => query.fetchNextPage()}
					loading={query.isFetchingNextPage}
				>
					Load more
				</Button>
			)}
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
				{items.map((s) => (
					<li key={s.id}>
						<Link
							href={`/app/chats/${s.organization.id}`}
							className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60"
						>
							<OrgAvatar
								name={s.displayName || s.email}
								kind="person"
								size="sm"
							/>
							<div className="min-w-0 flex-1">
								<p className="truncate font-medium">
									{s.displayName || s.email}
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
					</li>
				))}
			</ul>
			{query.hasNextPage && (
				<Button
					variant="outline"
					className="mt-3"
					onClick={() => query.fetchNextPage()}
					loading={query.isFetchingNextPage}
				>
					Load more
				</Button>
			)}
		</>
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
