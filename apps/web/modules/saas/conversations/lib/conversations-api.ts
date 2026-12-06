"use client";

import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import {
	ALL_MAILBOXES_SCOPE,
	useSelectedMailbox,
} from "@saas/mailboxes/lib/selected-mailbox-context";
import { orpcClient } from "@shared/lib/orpc-client";
import {
	type InfiniteData,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import type { AttachmentPayload } from "./attachments";

const PAGE_SIZE = 30;

type ConversationsPage = Awaited<
	ReturnType<typeof orpcClient.directory.conversations>
>;

/**
 * Conversations need one concrete mailbox. "All mailboxes" (or nothing
 * selected yet) falls back to the first connected mailbox.
 */
export function useActiveMailboxId(): string | null {
	const { selectedMailboxId } = useSelectedMailbox();
	const { data: mailboxes = [] } = useMailboxesQuery();
	if (selectedMailboxId && selectedMailboxId !== ALL_MAILBOXES_SCOPE) {
		return selectedMailboxId;
	}
	return mailboxes[0]?.id ?? null;
}

export const conversationKeys = {
	list: (mailboxId: string | null, search: string, filter: string) =>
		["conversations", mailboxId, search, filter] as const,
	categories: (mailboxId: string | null) =>
		["conversation-categories", mailboxId] as const,
	details: (mailboxId: string | null, messageId: string | null) =>
		["conversation-message-details", mailboxId, messageId] as const,
	blocked: (mailboxId: string | null) =>
		["blocked-senders", mailboxId] as const,
	messages: (
		mailboxId: string | null,
		orgId: string | null,
		search: string,
	) => ["conversation-messages", mailboxId, orgId, search] as const,
	organization: (mailboxId: string | null, orgId: string | null) =>
		["conversation-org", mailboxId, orgId] as const,
	senders: (mailboxId: string | null, search: string) =>
		["email-senders", mailboxId, search] as const,
};

export function useConversationsQuery(
	mailboxId: string | null,
	search: string,
	filter = "all",
) {
	return useInfiniteQuery({
		queryKey: conversationKeys.list(mailboxId, search, filter),
		queryFn: ({ pageParam }) =>
			orpcClient.directory.conversations({
				mailboxId: mailboxId as string,
				search: search || undefined,
				filter,
				limit: PAGE_SIZE,
				offset: pageParam,
			}),
		initialPageParam: 0,
		getNextPageParam: (last, pages) => {
			const loaded = pages.reduce(
				(n, p) => n + p.conversations.length,
				0,
			);
			return loaded < last.total ? loaded : undefined;
		},
		enabled: !!mailboxId,
		refetchInterval: 60_000,
	});
}

export type ConversationMessage = Awaited<
	ReturnType<typeof orpcClient.directory.messages>
>["messages"][number];

export function useConversationMessagesQuery(
	mailboxId: string | null,
	organizationId: string | null,
	search: string,
) {
	return useInfiniteQuery({
		queryKey: conversationKeys.messages(mailboxId, organizationId, search),
		queryFn: ({ pageParam }) =>
			orpcClient.directory.messages({
				mailboxId: mailboxId as string,
				organizationId: organizationId as string,
				search: search || undefined,
				before: pageParam,
				limit: 25,
			}),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (last) =>
			last.hasMore
				? last.messages[last.messages.length - 1]?.date
				: undefined,
		enabled: !!mailboxId && !!organizationId,
	});
}

export function useOrganizationQuery(
	mailboxId: string | null,
	organizationId: string | null,
) {
	return useQuery({
		queryKey: conversationKeys.organization(mailboxId, organizationId),
		queryFn: () =>
			orpcClient.directory.organization({
				mailboxId: mailboxId as string,
				organizationId: organizationId as string,
			}),
		enabled: !!mailboxId && !!organizationId,
		staleTime: 60_000,
	});
}

export function useSendersQuery(mailboxId: string | null, search: string) {
	return useInfiniteQuery({
		queryKey: conversationKeys.senders(mailboxId, search),
		queryFn: ({ pageParam }) =>
			orpcClient.directory.senders({
				mailboxId: mailboxId as string,
				search: search || undefined,
				limit: 50,
				offset: pageParam,
			}),
		initialPageParam: 0,
		getNextPageParam: (last, pages) => {
			const loaded = pages.reduce((n, p) => n + p.senders.length, 0);
			return loaded < last.total ? loaded : undefined;
		},
		enabled: !!mailboxId,
	});
}

/**
 * Fills in AI summaries for loaded messages that don't have one yet, a
 * batch at a time, then refreshes the conversation so they appear.
 */
export function useAutoSummaries(
	mailboxId: string | null,
	messages: ConversationMessage[],
	onDone: () => void,
) {
	const requested = useRef(new Set<string>());
	const missing = messages
		.filter(
			(m) =>
				!m.summary &&
				m.summaryStatus !== "failed" &&
				!requested.current.has(m.id),
		)
		.map((m) => m.id);
	const key = missing.join(",");

	useEffect(() => {
		if (!mailboxId || !key) {
			return;
		}
		const ids = key.split(",").slice(0, 10);
		for (const id of ids) {
			requested.current.add(id);
		}
		let cancelled = false;
		orpcClient.ai
			.summarizeEmails({ mailboxId, emailIds: ids })
			.then(() => {
				if (!cancelled) {
					onDone();
				}
			})
			.catch(() => {
				// Summaries are best-effort; bubbles fall back to the snippet.
			});
		return () => {
			cancelled = true;
		};
	}, [mailboxId, key, onDone]);
}

export function useMarkConversationReadMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (organizationId: string) =>
			orpcClient.directory.markRead({
				mailboxId: mailboxId as string,
				organizationId,
			}),
		// Clear the badge right away; the provider round-trip runs behind it.
		onMutate: async (organizationId: string) => {
			await queryClient.cancelQueries({
				queryKey: ["conversations", mailboxId],
			});
			queryClient.setQueriesData<InfiniteData<ConversationsPage>>(
				{ queryKey: ["conversations", mailboxId] },
				(data) =>
					data && {
						...data,
						pages: data.pages.map((page) => ({
							...page,
							conversations: page.conversations.map((c) =>
								c.organizationId === organizationId
									? { ...c, unreadCount: 0 }
									: c,
							),
						})),
					},
			);
		},
		onSettled: () =>
			queryClient.invalidateQueries({
				queryKey: ["conversations", mailboxId],
			}),
	});
}

export function useSmartRepliesMutation(mailboxId: string | null) {
	return useMutation({
		mutationFn: (input: { messageId: string; instruction: string }) =>
			orpcClient.ai.smartReplies({
				mailboxId: mailboxId as string,
				...input,
			}),
	});
}

/**
 * Sends a confirmed reply in the original thread, then pulls new mail so the
 * sent reply shows up in the conversation.
 */
export function useReplyMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: {
			messageId: string;
			body: string;
			attachments?: AttachmentPayload[];
		}) =>
			orpcClient.mailboxes.inbox.reply({
				mailboxId: mailboxId as string,
				...input,
			}),
		onSuccess: async () => {
			try {
				await orpcClient.mailboxes.inbox.sync({
					mailboxId: mailboxId as string,
				});
			} catch {
				// The reply was sent; it will appear after the next sync.
			}
			await queryClient.invalidateQueries({
				queryKey: ["conversation-messages", mailboxId],
			});
			await queryClient.invalidateQueries({
				queryKey: ["conversations", mailboxId],
			});
		},
	});
}

/** Chat-list tabs: All, Inbox, Unread, Important, AI categories, rule labels. */
export function useCategoriesQuery(mailboxId: string | null) {
	return useQuery({
		queryKey: conversationKeys.categories(mailboxId),
		queryFn: () =>
			orpcClient.directory.categories({ mailboxId: mailboxId as string }),
		enabled: !!mailboxId,
		staleTime: 60_000,
	});
}

/** Everything that shows a conversation or sender name. */
function invalidateDirectory(
	queryClient: ReturnType<typeof useQueryClient>,
	mailboxId: string | null,
) {
	for (const key of [
		"conversations",
		"conversation-org",
		"conversation-messages",
		"email-senders",
		"blocked-senders",
	]) {
		queryClient.invalidateQueries({ queryKey: [key, mailboxId] });
	}
}

export function useRenameConversationMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { organizationId: string; name: string }) =>
			orpcClient.directory.renameConversation({
				mailboxId: mailboxId as string,
				...input,
			}),
		onSuccess: () => invalidateDirectory(queryClient, mailboxId),
	});
}

export function useRenameSenderMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { senderId: string; name: string }) =>
			orpcClient.directory.renameSender({
				mailboxId: mailboxId as string,
				...input,
			}),
		onSuccess: () => invalidateDirectory(queryClient, mailboxId),
	});
}

export function useBlockSenderMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { email: string; block: boolean }) =>
			input.block
				? orpcClient.directory.blockSender({
						mailboxId: mailboxId as string,
						email: input.email,
					})
				: orpcClient.directory.unblockSender({
						mailboxId: mailboxId as string,
						email: input.email,
					}),
		onSuccess: () => invalidateDirectory(queryClient, mailboxId),
	});
}

export function useBlockedSendersQuery(mailboxId: string | null) {
	return useQuery({
		queryKey: conversationKeys.blocked(mailboxId),
		queryFn: () =>
			orpcClient.directory.blockedSenders({
				mailboxId: mailboxId as string,
			}),
		enabled: !!mailboxId,
	});
}

export function useStartChatMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: {
			to: string;
			subject: string;
			body: string;
			attachments?: AttachmentPayload[];
		}) =>
			orpcClient.directory.startChat({
				mailboxId: mailboxId as string,
				...input,
			}),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: ["conversations", mailboxId],
			}),
	});
}

/** Chat "Call": creates a Google Meet and emails the link to `to`. */
export function useStartCallMutation(mailboxId: string | null) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { to: string }) =>
			orpcClient.directory.startCall({
				mailboxId: mailboxId as string,
				...input,
			}),
		onSuccess: () =>
			queryClient.invalidateQueries({
				queryKey: ["conversations", mailboxId],
			}),
	});
}

export type MessageDetails = Awaited<
	ReturnType<typeof orpcClient.directory.messageDetails>
>;

export function useMessageDetailsQuery(
	mailboxId: string | null,
	messageId: string | null,
) {
	return useQuery({
		queryKey: conversationKeys.details(mailboxId, messageId),
		queryFn: () =>
			orpcClient.directory.messageDetails({
				mailboxId: mailboxId as string,
				messageId: messageId as string,
			}),
		enabled: !!mailboxId && !!messageId,
		staleTime: 5 * 60_000,
	});
}

export function useForwardMutation(mailboxId: string | null) {
	return useMutation({
		mutationFn: (input: { messageId: string; to: string; note?: string }) =>
			orpcClient.directory.forward({
				mailboxId: mailboxId as string,
				...input,
			}),
	});
}

/** Downloads an attachment through the API and saves it in the browser. */
export async function downloadAttachment(
	mailboxId: string,
	messageId: string,
	attachment: { attachmentId: string; filename: string; mimeType: string },
) {
	const { data } = await orpcClient.directory.attachment({
		mailboxId,
		messageId,
		attachmentId: attachment.attachmentId,
	});
	const base64 = data.replace(/-/g, "+").replace(/_/g, "/");
	const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
	const url = URL.createObjectURL(
		new Blob([bytes], {
			type: attachment.mimeType || "application/octet-stream",
		}),
	);
	const a = document.createElement("a");
	a.href = url;
	a.download = attachment.filename || "attachment";
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Calls `onReach` when the returned element scrolls into view — automatic
 * paging instead of a "Load more" button. Guarded so it fires once per page.
 */
export function useInfiniteScrollTrigger(
	onReach: () => void,
	enabled: boolean,
	rootMargin = "400px",
) {
	const ref = useRef<HTMLDivElement | null>(null);
	const callback = useRef(onReach);
	callback.current = onReach;
	useEffect(() => {
		const el = ref.current;
		if (!el || !enabled) {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((e) => e.isIntersecting)) {
					callback.current();
				}
			},
			{ rootMargin },
		);
		observer.observe(el);
		return () => observer.disconnect();
	}, [enabled, rootMargin]);
	return ref;
}

export type SavedContact = Awaited<
	ReturnType<typeof orpcClient.directory.savedContacts.list>
>["contacts"][number];

/** The user's address book (name ↔ email), also used by the assistant. */
export function useSavedContactsQuery(search: string) {
	return useInfiniteQuery({
		queryKey: ["saved-contacts", search],
		queryFn: ({ pageParam }) =>
			orpcClient.directory.savedContacts.list({
				search: search || undefined,
				limit: 50,
				offset: pageParam,
			}),
		initialPageParam: 0,
		getNextPageParam: (last, pages) => {
			const loaded = pages.reduce((n, p) => n + p.contacts.length, 0);
			return loaded < last.total ? loaded : undefined;
		},
	});
}

export function useSaveContactMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: {
			id?: string;
			name: string;
			email: string;
		}) => {
			if (input.id) {
				await orpcClient.directory.savedContacts.update({
					id: input.id,
					name: input.name,
					email: input.email,
				});
			} else {
				await orpcClient.directory.savedContacts.create({
					name: input.name,
					email: input.email,
				});
			}
		},
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: ["saved-contacts"] }),
	});
}

export function useDeleteSavedContactMutation() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) =>
			orpcClient.directory.savedContacts.remove({ id }),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: ["saved-contacts"] }),
	});
}
