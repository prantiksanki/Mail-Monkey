"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Input } from "@repo/ui/components/input";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Spinner } from "@repo/ui/components/spinner";
import { useQueryClient } from "@tanstack/react-query";
import {
	ArrowLeftIcon,
	BanIcon,
	ChevronDownIcon,
	ExternalLinkIcon,
	ForwardIcon,
	MoreVerticalIcon,
	PencilIcon,
	PhoneIcon,
	ReplyIcon,
	SearchIcon,
	SparklesIcon,
	StarIcon,
	XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	Fragment,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import {
	type ConversationMessage,
	conversationKeys,
	useActiveMailboxId,
	useAutoSummaries,
	useConversationMessagesQuery,
	useInfiniteScrollTrigger,
	useMarkConversationReadMutation,
	useOrganizationQuery,
	useStartCallMutation,
} from "../lib/conversations-api";
import { formatDayLabel, formatTime } from "../lib/format";
import {
	BlockSenderDialog,
	ForwardDialog,
	RenameDialog,
} from "./ConversationDialogs";
import { EmailDetailsSheet } from "./EmailDetailsSheet";
import { MessageAttachments } from "./MessageAttachments";
import { OrgAvatar } from "./OrgAvatar";
import { SenderProfileSheet } from "./SenderProfileSheet";
import { SmartReplyComposer } from "./SmartReplyComposer";

/**
 * One organization conversation, WhatsApp-style. Every bubble is a real
 * email that keeps its own provider thread; replies go to that thread.
 * Double-click a bubble (or use its ⋮ menu) for the original email.
 */
export function ConversationView({
	organizationId,
}: {
	organizationId: string;
}) {
	const mailboxId = useActiveMailboxId();
	const router = useRouter();
	const queryClient = useQueryClient();
	const [searchOpen, setSearchOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [search, setSearch] = useState("");
	const [openEmailId, setOpenEmailId] = useState<string | null>(null);
	const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
	// Bumped on Reply so the composer drafts AI replies for that email.
	const [draftRequest, setDraftRequest] = useState(0);
	const [forwarding, setForwarding] = useState<{
		id: string;
		subject: string;
	} | null>(null);
	const [renaming, setRenaming] = useState(false);
	const [profileOpen, setProfileOpen] = useState(false);
	const [blocking, setBlocking] = useState(false);
	const scrollRef = useRef<HTMLDivElement>(null);
	const stickToBottom = useRef(true);
	// Scroll height before loading older emails, to keep the view in place.
	const restoreFrom = useRef<number | null>(null);
	const [atBottomOnce, setAtBottomOnce] = useState(false);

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
	const messages = useMemo(() => {
		const seen = new Set<string>();
		return (messagesQuery.data?.pages.flatMap((p) => p.messages) ?? [])
			.filter((m) => !seen.has(m.id) && seen.add(m.id))
			.reverse();
	}, [messagesQuery.data]);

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

	// Opening the conversation marks every unread email read — locally at once,
	// and in the provider (Gmail UNREAD label removed) in the background.
	const markedFor = useRef<string | null>(null);
	const hasUnread = messages.some((m) => m.isUnread && !m.isOutgoing);
	useEffect(() => {
		if (mailboxId && hasUnread && markedFor.current !== organizationId) {
			markedFor.current = organizationId;
			markRead.mutate(organizationId, { onSuccess: refreshMessages });
		}
	}, [mailboxId, hasUnread, organizationId, markRead, refreshMessages]);

	// Keep the newest message in view unless the user scrolled up; after older
	// emails load at the top, keep the same message under the user's eyes.
	useLayoutEffect(() => {
		const el = scrollRef.current;
		if (!el || messages.length === 0) {
			return;
		}
		if (restoreFrom.current !== null) {
			el.scrollTop += el.scrollHeight - restoreFrom.current;
			restoreFrom.current = null;
		} else if (stickToBottom.current) {
			el.scrollTop = el.scrollHeight;
			setAtBottomOnce(true);
		}
	}, [messages.length]);

	const loadOlderRef = useInfiniteScrollTrigger(
		() => {
			const el = scrollRef.current;
			if (
				!el ||
				!messagesQuery.hasNextPage ||
				messagesQuery.isFetchingNextPage
			) {
				return;
			}
			restoreFrom.current = el.scrollHeight;
			stickToBottom.current = false;
			messagesQuery.fetchNextPage();
		},
		atBottomOnce && !!messagesQuery.hasNextPage,
		"200px",
	);

	const latestIncoming =
		[...messages].reverse().find((m) => !m.isOutgoing) ?? null;
	const replyTarget =
		messages.find((m) => m.id === replyTargetId) ?? latestIncoming;

	const startReply = (id: string) => {
		setReplyTargetId(id);
		setDraftRequest((n) => n + 1);
		// The composer sits at the bottom; bring it (and the latest mail) in view.
		const el = scrollRef.current;
		if (el) {
			el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
		}
	};

	const startCall = useStartCallMutation(mailboxId);

	const senders =
		org.data?.senders
			.filter((s) => !s.isBlocked)
			.map((s) => ({
				email: s.email,
				name: s.customName || s.displayName || s.email,
			})) ?? [];
	// Preselect whoever sent the latest incoming email.
	const latestSender = latestIncoming?.fromEmail.toLowerCase();
	senders.sort((a, b) =>
		a.email === latestSender ? -1 : b.email === latestSender ? 1 : 0,
	);

	// Opens the tab inside the click (so popup blockers allow it), then points
	// it at the Meet link once it exists — the caller joins without a prompt.
	const call = () => {
		const to = senders[0]?.email;
		if (!to || startCall.isPending) {
			return;
		}
		const tab = window.open("about:blank", "_blank");
		startCall.mutate(
			{ to },
			{
				onSuccess: ({ meetLink }) => {
					if (tab) {
						tab.location.href = meetLink;
					} else {
						window.open(meetLink, "_blank");
					}
					toast.success("Call started — link sent to them");
				},
				onError: (e) => {
					tab?.close();
					toast.error(e.message || "Couldn't start the call");
				},
			},
		);
	};

	return (
		<div className="flex h-full flex-col">
			<header className="flex items-center gap-2 border-b bg-card px-2 py-2.5 sm:gap-3 sm:px-4">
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
				{/* Name and picture open the sender's details. */}
				<button
					type="button"
					onClick={() => setProfileOpen(true)}
					className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none sm:gap-3"
					aria-label="Show sender details"
				>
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
								? org.data.customName
									? org.data.originalName
									: (org.data.domain ??
										org.data.senders[0]?.email ??
										`${org.data.emailCount} emails`)
								: " "}
						</p>
					</div>
				</button>
				<Button
					variant="ghost"
					size="icon"
					aria-label="Start a Google Meet call"
					disabled={senders.length === 0 || startCall.isPending}
					onClick={call}
				>
					{startCall.isPending ? (
						<Spinner className="size-5" />
					) : (
						<PhoneIcon className="size-5" />
					)}
				</Button>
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
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Conversation options"
						>
							<MoreVerticalIcon className="size-5" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-52">
						<DropdownMenuItem
							disabled={!org.data}
							onSelect={() => setRenaming(true)}
						>
							<PencilIcon className="mr-2 size-4" />
							Rename contact
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							disabled={senders.length === 0}
							onSelect={() => setBlocking(true)}
							className="text-destructive focus:text-destructive"
						>
							<BanIcon className="mr-2 size-4" />
							Block sender
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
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
				{/* Scrolling up to here loads earlier emails automatically. */}
				<div ref={loadOlderRef} className="flex h-6 justify-center">
					{messagesQuery.isFetchingNextPage && (
						<Spinner className="size-5 text-muted-foreground" />
					)}
					{messagesQuery.isFetchNextPageError && (
						<Button
							variant="link"
							size="sm"
							onClick={() => messagesQuery.fetchNextPage()}
						>
							Couldn't load earlier emails — retry
						</Button>
					)}
				</div>
				{messagesQuery.isLoading ? (
					<BubbleSkeleton />
				) : messagesQuery.isError ? (
					<p className="py-10 text-center text-muted-foreground text-sm">
						Couldn't load this conversation.{" "}
						<Button
							variant="link"
							onClick={() => messagesQuery.refetch()}
						>
							Try again
						</Button>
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
										mailboxId={mailboxId}
										message={m}
										selected={replyTarget?.id === m.id}
										onOpen={() => setOpenEmailId(m.id)}
										onReply={
											m.isOutgoing
												? undefined
												: () => startReply(m.id)
										}
										onForward={() =>
											setForwarding({
												id: m.id,
												subject: m.subject,
											})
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
				draftRequest={draftRequest}
				onClearTarget={
					replyTargetId ? () => setReplyTargetId(null) : undefined
				}
			/>

			<EmailDetailsSheet
				mailboxId={mailboxId}
				messageId={openEmailId}
				onClose={() => setOpenEmailId(null)}
				onReply={startReply}
				onForward={setForwarding}
			/>
			<SenderProfileSheet
				mailboxId={mailboxId}
				organizationId={organizationId}
				open={profileOpen}
				onClose={() => setProfileOpen(false)}
			/>
			<ForwardDialog
				mailboxId={mailboxId}
				message={forwarding}
				onClose={() => setForwarding(null)}
			/>
			<RenameDialog
				mailboxId={mailboxId}
				target={
					renaming && org.data
						? {
								organizationId: org.data.id,
								currentName: org.data.customName ?? "",
								originalName: org.data.originalName,
								email:
									org.data.kind === "person"
										? org.data.senders[0]?.email
										: undefined,
							}
						: null
				}
				onClose={() => setRenaming(false)}
			/>
			<BlockSenderDialog
				mailboxId={mailboxId}
				senders={blocking ? senders : null}
				onClose={() => setBlocking(false)}
				onBlocked={() => {
					// A person conversation is gone once its only sender is blocked.
					if (senders.length <= 1) {
						router.push("/app/chats");
					}
				}}
			/>
		</div>
	);
}

function MessageBubble({
	mailboxId,
	message: m,
	selected,
	onOpen,
	onReply,
	onForward,
}: {
	mailboxId: string | null;
	message: ConversationMessage;
	selected: boolean;
	onOpen: () => void;
	onReply?: () => void;
	onForward: () => void;
}) {
	const text = m.summary || m.snippet || "(no preview)";
	return (
		<div
			className={cn(
				"flex",
				m.isOutgoing ? "justify-end" : "justify-start",
			)}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: double-click is a shortcut; the ⋮ menu offers the same actions accessibly */}
			<div
				onDoubleClick={onOpen}
				title="Double-click to open the original email"
				className={cn(
					"group relative max-w-[85%] rounded-2xl py-2.5 pr-9 pl-3.5 shadow-sm sm:max-w-[70%]",
					m.isOutgoing
						? "rounded-br-sm bg-primary/10 text-foreground"
						: "rounded-bl-sm border bg-card",
					selected && !m.isOutgoing && "ring-2 ring-primary/40",
				)}
			>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Message options"
							className="absolute top-1 right-1 size-7 text-muted-foreground opacity-60 transition-opacity hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
						>
							<ChevronDownIcon className="size-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-44">
						{onReply && (
							<DropdownMenuItem onSelect={onReply}>
								<ReplyIcon className="mr-2 size-4" />
								Reply
							</DropdownMenuItem>
						)}
						<DropdownMenuItem onSelect={onOpen}>
							<ExternalLinkIcon className="mr-2 size-4" />
							Open email
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={onForward}>
							<ForwardIcon className="mr-2 size-4" />
							Forward
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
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
				<MessageAttachments
					mailboxId={mailboxId}
					messageId={m.id}
					attachments={m.attachments}
					// Attachment metadata (and downloads) come from Gmail.
					canDownload
				/>
				<div className="mt-1 flex items-center justify-end gap-1.5">
					<span className="text-[11px] text-muted-foreground">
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
