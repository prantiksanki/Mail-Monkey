import { ORPCError } from "@orpc/server";
import {
	type EmailAttachmentMeta,
	getBlockedSenderEmails,
	getEmailOrganizationWithSenders,
	getOrganizationActivity,
	listConversationEmails,
	listEmailConversations,
	listEmailSenders,
	listSavedContacts,
	listUnreadConversationEmailIds,
	markEmailsRead,
	savedContactNamesForOrganizations,
	saveEmailAttachmentMeta,
} from "@repo/database";
import { logger } from "@repo/logs";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { isFreshSummary } from "../../ai/lib/email-summary.prompt";
import { parseGmailMessage } from "../../mailboxes/lib/email-parser";
import { getMessageStructure } from "../../mailboxes/lib/gmail-client";
import { getMailProvider } from "../../mailboxes/lib/mail-provider";
import { verifyMailboxOwnership } from "../../mailboxes/lib/ownership";
import {
	conversationFilterWhere,
	parseConversationFilter,
} from "../lib/conversation-filters";
import { ensureDirectoryIndexed } from "../lib/directory-service";
import { labelMatchValues } from "../lib/labels";

/** WhatsApp-style inbox: one row per organization, newest first. */
export const listConversations = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/conversations",
		tags: ["Conversations"],
		summary: "List organization conversations",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			search: z.string().max(200).optional(),
			/** Category tab: all | inbox | unread | important | category:X | label:Name */
			filter: z.string().max(200).optional(),
			limit: z.number().int().min(1).max(100).default(30),
			offset: z.number().int().min(0).default(0),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		await ensureDirectoryIndexed(mailbox);
		const filter = parseConversationFilter(input.filter);
		const where = conversationFilterWhere(
			filter,
			filter.type === "label"
				? await labelMatchValues(mailbox, filter.label)
				: [],
		);
		const { items, total } = await listEmailConversations(mailbox.id, {
			search: input.search,
			searchEmails: input.search?.trim()
				? (
						await listSavedContacts(context.user.id, {
							search: input.search,
							limit: 50,
							offset: 0,
						})
					).rows.map((c) => c.email)
				: [],
			limit: input.limit,
			offset: input.offset,
			where,
			// Inbox/Important/category/label tabs pick WHICH chats show, but a
			// chat's position and preview follow its newest message, including
			// replies you sent (like WhatsApp).
			membershipOnly: filter.type !== "all" && filter.type !== "unread",
		});
		const contactNames = await savedContactNamesForOrganizations(
			context.user.id,
			mailbox.id,
			items.map((c) => c.organizationId),
		);
		return {
			conversations: items.map((c) => ({
				...c,
				// A saved contact's name wins unless the chat was renamed.
				name:
					c.name === c.originalName
						? (contactNames.get(c.organizationId) ?? c.name)
						: c.name,
				// Long summaries from before the short format fall back to the
				// snippet until they're regenerated.
				latestSummary: isFreshSummary(c.latestSummary)
					? c.latestSummary
					: null,
				latestAt: c.latestAt.toISOString(),
			})),
			total,
		};
	});

/** Organization details with its unique senders. */
export const getOrganization = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/organizations/{organizationId}",
		tags: ["Conversations"],
		summary: "Get an organization and its senders",
	})
	.input(z.object({ mailboxId: z.string(), organizationId: z.string() }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const org = await getEmailOrganizationWithSenders(
			mailbox.id,
			input.organizationId,
		);
		if (!org) {
			throw new ORPCError("NOT_FOUND", {
				message: "Organization not found",
			});
		}
		const [blockedList, activity] = await Promise.all([
			getBlockedSenderEmails(mailbox.id),
			getOrganizationActivity(mailbox.id, org.id),
		]);
		const blocked = new Set(blockedList);
		const contactName = (
			await savedContactNamesForOrganizations(
				context.user.id,
				mailbox.id,
				[org.id],
			)
		).get(org.id);
		return {
			id: org.id,
			threadCount: activity.threadCount,
			lastReceivedAt: activity.lastReceivedAt?.toISOString() ?? null,
			name: org.customName || contactName || org.name,
			originalName: org.name,
			customName: org.customName,
			kind: org.kind,
			domain: org.domain,
			avatarUrl: org.avatarUrl,
			emailCount: org._count.emails,
			senders: org.senders.map((s) => ({
				id: s.id,
				email: s.normalizedEmail,
				displayName: s.displayName,
				customName: s.customName,
				domain: s.domain,
				emailCount: s._count.emails,
				isBlocked: blocked.has(s.normalizedEmail),
				lastEmailAt:
					activity.lastEmailBySender.get(s.id)?.toISOString() ?? null,
			})),
		};
	});

/** Unique sender directory (every address that has emailed this mailbox or been emailed by it). */
export const listSenders = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/senders",
		tags: ["Conversations"],
		summary: "List unique senders",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			search: z.string().max(200).optional(),
			organizationId: z.string().optional(),
			limit: z.number().int().min(1).max(100).default(50),
			offset: z.number().int().min(0).default(0),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		await ensureDirectoryIndexed(mailbox);
		const [{ rows, total }, blockedList] = await Promise.all([
			listEmailSenders(mailbox.id, input),
			getBlockedSenderEmails(mailbox.id),
		]);
		const blocked = new Set(blockedList);
		return {
			senders: rows.map((s) => ({
				id: s.id,
				email: s.normalizedEmail,
				displayName: s.displayName,
				customName: s.customName,
				domain: s.domain,
				emailCount: s._count.emails,
				isBlocked: blocked.has(s.normalizedEmail),
				organization: {
					id: s.organization.id,
					name: s.organization.customName || s.organization.name,
					kind: s.organization.kind,
				},
			})),
			total,
		};
	});

/** Emails of one organization conversation, newest first; page with `before`. */
export const listConversationMessages = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/conversations/{organizationId}/messages",
		tags: ["Conversations"],
		summary: "List messages in an organization conversation",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			organizationId: z.string(),
			search: z.string().max(200).optional(),
			before: z.string().datetime().optional(),
			limit: z.number().int().min(1).max(50).default(25),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const rows = await listConversationEmails(
			mailbox.id,
			input.organizationId,
			{
				search: input.search,
				before: input.before ? new Date(input.before) : undefined,
				limit: input.limit,
			},
		);
		// Older mail was stored before attachment metadata was kept: read the
		// files list (structure only, no content) from Gmail once and save it.
		const attachmentsById = new Map<string, EmailAttachmentMeta[]>();
		for (const m of rows) {
			if (m.attachmentCount !== null) {
				attachmentsById.set(
					m.id,
					(m.attachments as EmailAttachmentMeta[] | null) ?? [],
				);
			}
		}
		if (mailbox.provider === "GOOGLE") {
			const missing = rows.filter((m) => m.attachmentCount === null);
			for (let i = 0; i < missing.length; i += 6) {
				await Promise.all(
					missing.slice(i, i + 6).map(async (m) => {
						try {
							const parsed = parseGmailMessage(
								(await getMessageStructure(
									mailbox.accountId,
									m.id,
								)) as Parameters<typeof parseGmailMessage>[0],
							);
							await saveEmailAttachmentMeta(
								mailbox.id,
								m.id,
								parsed.attachments,
							);
							attachmentsById.set(m.id, parsed.attachments);
						} catch {
							// Unknown for now; retried on the next load.
						}
					}),
				);
			}
		}
		return {
			messages: rows.map((m) => ({
				id: m.id,
				threadId: m.threadId,
				from: m.from,
				fromEmail: m.fromEmail,
				to: m.to,
				subject: m.subject,
				snippet: m.snippet,
				// Older, longer summaries are re-requested in the short format.
				summary: isFreshSummary(m.aiSummary) ? m.aiSummary : null,
				summaryStatus: isFreshSummary(m.aiSummary)
					? m.aiSummaryStatus
					: null,
				isUnread: m.isUnread,
				isOutgoing: m.isOutgoing ?? false,
				isImportant: m.labelIds.includes("IMPORTANT"),
				date: m.internalDate.toISOString(),
				senderName:
					m.senderIdentity?.customName ||
					m.senderIdentity?.displayName ||
					null,
				attachments: (attachmentsById.get(m.id) ?? []).map((a) => ({
					attachmentId: a.attachmentId,
					filename: a.filename,
					mimeType: a.mimeType,
					size: a.size,
				})),
			})),
			hasMore: rows.length === input.limit,
		};
	});

const MARK_READ_CONCURRENCY = 8;
/** Per call; a conversation with 99+ unread is cleared in one go. */
const MARK_READ_MAX = 1000;

/** Marks every unread email in a conversation as read (provider + local DB). */
export const markConversationRead = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/conversations/{organizationId}/mark-read",
		tags: ["Conversations"],
		summary: "Mark a conversation as read",
	})
	.input(z.object({ mailboxId: z.string(), organizationId: z.string() }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const ids = await listUnreadConversationEmailIds(
			mailbox.id,
			input.organizationId,
			MARK_READ_MAX,
		);
		const provider = getMailProvider(mailbox.provider);
		// Provider calls run in parallel (a few at a time), then one bulk DB
		// update — sequential per-email round-trips made opening a chat slow.
		const done: string[] = [];
		for (let i = 0; i < ids.length; i += MARK_READ_CONCURRENCY) {
			await Promise.all(
				ids.slice(i, i + MARK_READ_CONCURRENCY).map(async (id) => {
					try {
						await provider.markRead(mailbox.accountId, id);
						done.push(id);
					} catch (error) {
						logger.warn("[conversations] mark-read failed", {
							messageId: id,
							error:
								error instanceof Error
									? error.message
									: String(error),
						});
					}
				}),
			);
		}
		await markEmailsRead(mailbox.id, done);
		return { marked: done.length };
	});
