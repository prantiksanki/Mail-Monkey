"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import {
	ArrowLeftIcon,
	ExternalLinkIcon,
	ReplyIcon,
	SearchIcon,
	SparklesIcon,
	StarIcon,
	XIcon,
} from "lucide-react";
import Link from "next/link";
import {
	Fragment,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	type ConversationMessage,
	conversationKeys,
	useActiveMailboxId,
	useAutoSummaries,
	useConversationMessagesQuery,
	useMarkConversationReadMutation,
	useOrganizationQuery,
} from "../lib/conversations-api";
import { formatDayLabel, formatTime } from "../lib/format";
import { OrgAvatar } from "./OrgAvatar";
import { OriginalEmailDialog } from "./OriginalEmailDialog";
import { SmartReplyComposer } from "./SmartReplyComposer";

/**
 * One organization conversation, WhatsApp-style. Every bubble is a real
 * email that keeps its own provider thread; replies go to that thread.
 */
export function ConversationView({
	organizationId,
}: {
	organizationId: string;
}) {
	const mailboxId = useActiveMailboxId();
	const queryClient = useQueryClient();
	const [searchOpen, setSearchOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [search, setSearch] = useState("");
	const [openEmailId, setOpenEmailId] = useState<string | null>(null);
	const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
	const scrollRef = useRef<HTMLDivElement>(null);
	const stickToBottom = useRef(true);

	useEffect(() => {
		const t = setTimeout(() => setSearch(query.trim()), 300);
		return () => clearTimeout(t);
	}, [query]);

	const org = useOrganizationQuery(mailboxId, organizationId);
	const messagesQuery = useConversationMessagesQuery(
		mailboxId,
		organizationId,
		search,
	);
	const markRead = useMarkConversationReadMutation(mailboxId);

	// Server pages are newest-first; the chat reads oldest → newest.
	const messages = useMemo(
		() =>
			(messagesQuery.data?.pages.flatMap((p) => p.messages) ?? [])
				.slice()
				.reverse(),
		[messagesQuery.data],
	);

	const refreshMessages = useCallback(() => {
		queryClient.invalidateQueries({
			queryKey: conversationKeys.messages(
				mailboxId,
				organizationId,
				search,
			),
		});
	}, [queryClient, mailboxId, organizationId, search]);
	useAutoSummaries(mailboxId, messages, refreshMessages);

	// Opening the conversation marks it read (provider + local), once.
	const markedFor = useRef<string | null>(null);
	const hasUnread = messages.some((m) => m.isUnread && !m.isOutgoing);
	useEffect(() => {
		if (mailboxId && hasUnread && markedFor.current !== organizationId) {
			markedFor.current = organizationId;
			markRead.mutate(organizationId, { onSuccess: refreshMessages });
		}
	}, [mailboxId, hasUnread, organizationId, markRead, refreshMessages]);

	// Keep the newest message in view unless the user scrolled up.
	useEffect(() => {
		const el = scrollRef.current;
		if (el && stickToBottom.current) {
			el.scrollTop = el.scrollHeight;
		}
	}, [messages.length]);

	const latestIncoming =
		[...messages].reverse().find((m) => !m.isOutgoing) ?? null;
	const replyTarget =
		messages.find((m) => m.id === replyTargetId) ?? latestIncoming;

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
				<OrgAvatar
					name={org.data?.name ?? ""}
					kind={org.data?.kind}
					size="sm"
				/>
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold">
						{org.data?.name ?? "Loading…"}
					</p>
					<p className="truncate text-muted-foreground text-xs">
						{org.data
							? (org.data.domain ??
								org.data.senders[0]?.email ??
								`${org.data.emailCount} emails`)
							: " "}
					</p>
				</div>
				<Button
					variant="ghost"
					size="icon"
					aria-label={
						searchOpen ? "Close search" : "Search this conversation"
					}
					onClick={() => {
						setSearchOpen((v) => !v);
						setQuery("");
					}}
				>
					{searchOpen ? (
						<XIcon className="size-5" />
					) : (
						<SearchIcon className="size-5" />
					)}
				</Button>
			</header>
			{searchOpen && (
				<div className="border-b bg-card px-4 py-2">
					<Input
						autoFocus
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search in this conversation"
						aria-label="Search in this conversation"
					/>
				</div>
			)}

			<div
				ref={scrollRef}
				onScroll={(e) => {
					const el = e.currentTarget;
					stickToBottom.current =
						el.scrollHeight - el.scrollTop - el.clientHeight < 80;
				}}
				className="flex-1 overflow-y-auto bg-muted/30 px-3 py-4 sm:px-6"
			>
				{messagesQuery.hasNextPage && (
					<div className="mb-4 flex justify-center">
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								stickToBottom.current = false;
								messagesQuery.fetchNextPage();
							}}
							loading={messagesQuery.isFetchingNextPage}
						>
							Load earlier emails
						</Button>
					</div>
				)}
				{messagesQuery.isLoading ? (
					<BubbleSkeleton />
				) : messagesQuery.isError ? (
					<p className="py-10 text-center text-muted-foreground text-sm">
						Couldn't load this conversation.
					</p>
				) : messages.length === 0 ? (
					<p className="py-10 text-center text-muted-foreground text-sm">
						{search
							? "No emails match your search."
							: "No emails here yet."}
					</p>
				) : (
					<div className="mx-auto flex max-w-3xl flex-col gap-2">
						{messages.map((m, i) => {
							const day = formatDayLabel(m.date);
							const newDay =
								i === 0 ||
								formatDayLabel(messages[i - 1].date) !== day;
							return (
								<Fragment key={m.id}>
									{newDay && (
										<div className="my-2 self-center rounded-full bg-card px-3 py-1 text-muted-foreground text-xs shadow-sm">
											{day}
										</div>
									)}
									<MessageBubble
										message={m}
										selected={replyTarget?.id === m.id}
										onOpen={() => setOpenEmailId(m.id)}
										onReply={
											m.isOutgoing
												? undefined
												: () => setReplyTargetId(m.id)
										}
									/>
								</Fragment>
							);
						})}
					</div>
				)}
			</div>

			<SmartReplyComposer
				mailboxId={mailboxId}
				target={replyTarget}
				onClearTarget={
					replyTargetId ? () => setReplyTargetId(null) : undefined
				}
			/>

			<OriginalEmailDialog
				mailboxId={mailboxId}
				messageId={openEmailId}
				onClose={() => setOpenEmailId(null)}
			/>
		</div>
	);
}

function MessageBubble({
	message: m,
	selected,
	onOpen,
	onReply,
}: {
	message: ConversationMessage;
	selected: boolean;
	onOpen: () => void;
	onReply?: () => void;
}) {
	const text = m.summary || m.snippet || "(no preview)";
	return (
		<div
			className={cn(
				"flex",
				m.isOutgoing ? "justify-end" : "justify-start",
			)}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: double-click is a shortcut; the "Open email" button below is the accessible action */}
			<div
				onDoubleClick={onOpen}
				title="Double-click to open the original email"
				className={cn(
					"group relative max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm sm:max-w-[70%]",
					m.isOutgoing
						? "rounded-br-sm bg-primary/10 text-foreground"
						: "rounded-bl-sm border bg-card",
					selected && !m.isOutgoing && "ring-2 ring-primary/40",
				)}
			>
				{!m.isOutgoing && (
					<p className="mb-0.5 truncate font-medium text-primary text-xs">
						{m.senderName || m.fromEmail}
					</p>
				)}
				<p className="font-semibold text-sm leading-snug">
					{m.isImportant && (
						<StarIcon
							className="-mt-0.5 mr-1 inline size-3.5 fill-amber-400 text-amber-400"
							aria-label="Important"
						/>
					)}
					{m.subject || "(no subject)"}
				</p>
				<p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
					{m.summary && (
						<SparklesIcon
							className="-mt-0.5 mr-1 inline size-3.5 text-primary"
							aria-label="AI summary"
						/>
					)}
					{text}
				</p>
				{!m.summary && m.summaryStatus !== "failed" && (
					<p className="mt-1 text-muted-foreground text-xs">
						Summarizing…
					</p>
				)}
				<div className="mt-1.5 flex items-center justify-end gap-1">
					<Button
						variant="ghost"
						size="sm"
						className="h-7 px-2 text-xs"
						onClick={onOpen}
					>
						<ExternalLinkIcon className="mr-1 size-3.5" />
						Open email
					</Button>
					{onReply && (
						<Button
							variant="ghost"
							size="sm"
							className="h-7 px-2 text-xs"
							onClick={onReply}
						>
							<ReplyIcon className="mr-1 size-3.5" />
							Reply
						</Button>
					)}
					<span className="ml-1 text-[11px] text-muted-foreground">
						{formatTime(m.date)}
					</span>
					{m.isUnread && !m.isOutgoing && (
						<span className="size-2 rounded-full bg-primary">
							<span className="sr-only">Unread</span>
						</span>
					)}
				</div>
			</div>
		</div>
	);
}

function BubbleSkeleton() {
	return (
		<div className="mx-auto flex max-w-3xl flex-col gap-3">
			{[60, 45, 70, 50].map((w, i) => (
				<Skeleton
					key={i}
					className={cn(
						"h-20 rounded-2xl",
						i % 2 ? "self-end" : "self-start",
					)}
					style={{ width: `${w}%` }}
				/>
			))}
		</div>
	);
}
