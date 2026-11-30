"use client";

import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import {
	ALL_MAILBOXES_SCOPE,
	useSelectedMailbox,
} from "@saas/mailboxes/lib/selected-mailbox-context";
import { orpcClient } from "@shared/lib/orpc-client";
import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";

const PAGE_SIZE = 30;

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
	list: (mailboxId: string | null, search: string) =>
		["conversations", mailboxId, search] as const,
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
) {
	return useInfiniteQuery({
		queryKey: conversationKeys.list(mailboxId, search),
		queryFn: ({ pageParam }) =>
			orpcClient.directory.conversations({
				mailboxId: mailboxId as string,
				search: search || undefined,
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
		onSuccess: () =>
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
		mutationFn: (input: { messageId: string; body: string }) =>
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
