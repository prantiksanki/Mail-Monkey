"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import {
	InboxIcon,
	MessageSquarePlusIcon,
	SearchIcon,
	SparklesIcon,
	StarIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
	useActiveMailboxId,
	useCategoriesQuery,
	useConversationsQuery,
	useInfiniteScrollTrigger,
} from "../lib/conversations-api";
import { formatChatTime } from "../lib/format";
import { ChatsTopBar } from "./ChatsTopBar";
import { MailboxSyncBanner } from "./MailboxSyncBanner";
import { OrgAvatar } from "./OrgAvatar";

/**
 * Home tab: one row per organization (or person), newest first — like a
 * WhatsApp chat list. Each row shows the latest AI summary (or snippet).
 */
export function ConversationList() {
	const mailboxId = useActiveMailboxId();
	const [query, setQuery] = useState("");
	const [search, setSearch] = useState("");
	// Opens on Inbox; "All" also shows archived and sent conversations.
	const [filter, setFilter] = useState("inbox");
	const isMainView = filter === "all" || filter === "inbox";

	useEffect(() => {
		const t = setTimeout(() => setSearch(query.trim()), 300);
		return () => clearTimeout(t);
	}, [query]);

	const categories = useCategoriesQuery(mailboxId);
	const conversations = useConversationsQuery(mailboxId, search, filter);
	// Pages are offset-based; drop repeats if the list shifted between pages.
	const seen = new Set<string>();
	const items = (
		conversations.data?.pages.flatMap((p) => p.conversations) ?? []
	).filter((c) => !seen.has(c.organizationId) && seen.add(c.organizationId));
	const loadMoreRef = useInfiniteScrollTrigger(() => {
		if (conversations.hasNextPage && !conversations.isFetchingNextPage) {
			conversations.fetchNextPage();
		}
	}, !!conversations.hasNextPage);
	const tabs = categories.data?.categories ?? [
		{ key: "all", label: "All", kind: "system" as const },
		{ key: "inbox", label: "Inbox", kind: "system" as const },
	];

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-20">
			<ChatsTopBar />

			<MailboxSyncBanner
				mailboxId={mailboxId}
				onProgress={() => conversations.refetch()}
			/>

			<div className="relative">
				<SearchIcon className="-translate-y-1/2 pointer-events-none absolute top-1/2 left-3 size-4 text-muted-foreground" />
				<Input
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder="Search organizations, people or addresses"
					className="h-11 rounded-full pl-9"
					aria-label="Search conversations"
				/>
			</div>

			<div
				role="tablist"
				aria-label="Categories"
				className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0"
			>
				{tabs.map((tab) => (
					<button
						key={tab.key}
						type="button"
						role="tab"
						aria-selected={filter === tab.key}
						onClick={() => setFilter(tab.key)}
						className={cn(
							"shrink-0 rounded-full border px-3.5 py-1.5 font-medium text-sm transition-colors",
							filter === tab.key
								? "border-primary bg-primary text-primary-foreground"
								: "bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
						)}
					>
						{tab.label}
					</button>
				))}
			</div>

			<div className="overflow-hidden rounded-2xl border bg-card">
				{conversations.isLoading || !mailboxId ? (
					<ListSkeleton />
				) : conversations.isError ? (
					<div className="p-8 text-center text-muted-foreground text-sm">
						Couldn't load your conversations.{" "}
						<Button
							variant="link"
							onClick={() => conversations.refetch()}
						>
							Try again
						</Button>
					</div>
				) : items.length === 0 ? (
					<div className="flex flex-col items-center gap-2 p-10 text-center">
						<InboxIcon className="size-8 text-muted-foreground" />
						<p className="font-medium">
							{search
								? "No matches"
								: !isMainView
									? "Nothing in this category"
									: "No conversations yet"}
						</p>
						<p className="text-muted-foreground text-sm">
							{search
								? "Try another name or address."
								: !isMainView
									? "Conversations show up here as matching mail arrives."
									: "Your email will appear here, grouped by who it's from."}
						</p>
					</div>
				) : (
					<ul className="divide-y">
						{items.map((c) => {
							const preview =
								c.latestSummary ||
								c.latestPreview ||
								c.latestSubject;
							return (
								<li key={c.organizationId}>
									<Link
										href={`/app/chats/${c.organizationId}`}
										className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
									>
										<OrgAvatar
											name={c.name}
											kind={c.kind}
										/>
										<div className="min-w-0 flex-1">
											<div className="flex items-baseline justify-between gap-2">
												<span
													className={cn(
														"truncate font-medium",
														c.unreadCount > 0 &&
															"font-semibold",
													)}
												>
													{c.name}
												</span>
												<span
													className={cn(
														"shrink-0 text-xs",
														c.unreadCount > 0
															? "font-semibold text-primary"
															: "text-muted-foreground",
													)}
												>
													{formatChatTime(c.latestAt)}
												</span>
											</div>
											<div className="mt-0.5 flex items-center gap-2">
												{c.latestSummary && (
													<SparklesIcon
														className="size-3.5 shrink-0 text-primary"
														aria-label="AI summary"
													/>
												)}
												<p className="line-clamp-1 flex-1 text-muted-foreground text-sm">
													{c.latestIsOutgoing && (
														<span className="font-medium">
															You:{" "}
														</span>
													)}
													{preview}
												</p>
												{c.hasImportant && (
													<StarIcon
														className="size-3.5 shrink-0 fill-amber-400 text-amber-400"
														aria-label="Important"
													/>
												)}
												{c.unreadCount > 0 && (
													<span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 font-semibold text-[11px] text-primary-foreground">
														{c.unreadCount > 99
															? "99+"
															: c.unreadCount}
													</span>
												)}
											</div>
										</div>
									</Link>
								</li>
							);
						})}
					</ul>
				)}
			</div>

			{/* Reaching this sentinel loads the next page — no "Load more" button. */}
			<div ref={loadMoreRef} className="flex justify-center py-2">
				{conversations.isFetchingNextPage && (
					<Spinner className="size-5 text-muted-foreground" />
				)}
				{conversations.isFetchNextPageError && (
					<Button
						variant="link"
						size="sm"
						onClick={() => conversations.fetchNextPage()}
					>
						Couldn't load more — retry
					</Button>
				)}
			</div>

			<Button
				asChild
				size="icon"
				className="fixed right-5 bottom-24 z-20 size-14 rounded-2xl shadow-lg md:right-[max(1.25rem,calc(50%-24rem))]"
			>
				<Link href="/app/chats/new" aria-label="New chat">
					<MessageSquarePlusIcon className="size-6" />
				</Link>
			</Button>
		</div>
	);
}

function ListSkeleton() {
	return (
		<ul className="divide-y">
			{Array.from({ length: 7 }, (_, i) => (
				<li key={i} className="flex items-center gap-3 px-4 py-3">
					<Skeleton className="size-11 rounded-full" />
					<div className="flex-1 space-y-2">
						<Skeleton className="h-4 w-1/3" />
						<Skeleton className="h-3 w-3/4" />
					</div>
				</li>
			))}
		</ul>
	);
}
