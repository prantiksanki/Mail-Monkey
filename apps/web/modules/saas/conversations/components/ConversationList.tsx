"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { MailboxSwitcher } from "@saas/mailboxes/components/MailboxSwitcher";
import { useSelectedMailbox } from "@saas/mailboxes/lib/selected-mailbox-context";
import { InboxIcon, SearchIcon, SparklesIcon, StarIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
	useActiveMailboxId,
	useConversationsQuery,
} from "../lib/conversations-api";
import { formatChatTime } from "../lib/format";
import { MailboxSyncBanner } from "./MailboxSyncBanner";
import { OrgAvatar } from "./OrgAvatar";

/**
 * Home tab: one row per organization (or person), newest first — like a
 * WhatsApp chat list. Each row shows the latest AI summary (or snippet).
 */
export function ConversationList() {
	const mailboxId = useActiveMailboxId();
	const { setSelectedMailboxId } = useSelectedMailbox();
	const [query, setQuery] = useState("");
	const [search, setSearch] = useState("");

	useEffect(() => {
		const t = setTimeout(() => setSearch(query.trim()), 300);
		return () => clearTimeout(t);
	}, [query]);

	const conversations = useConversationsQuery(mailboxId, search);
	const items =
		conversations.data?.pages.flatMap((p) => p.conversations) ?? [];

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
			<div className="flex items-center justify-between gap-3">
				<h1 className="font-semibold text-2xl tracking-tight">Chats</h1>
				<MailboxSwitcher onSwitch={(id) => setSelectedMailboxId(id)} />
			</div>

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
							{search ? "No matches" : "No conversations yet"}
						</p>
						<p className="text-muted-foreground text-sm">
							{search
								? "Try another name or address."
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

			{conversations.hasNextPage && (
				<Button
					variant="outline"
					className="self-center"
					onClick={() => conversations.fetchNextPage()}
					loading={conversations.isFetchingNextPage}
				>
					Load more
				</Button>
			)}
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
