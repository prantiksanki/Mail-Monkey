import { getEmailById, updateEmailBody } from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { parseGmailMessage } from "../lib/email-parser";
import { getMessage } from "../lib/gmail-client";
import { imapProvider } from "../lib/imap-provider";
import { getOutlookMessage } from "../lib/outlook-client";
import { verifyMailboxOwnership } from "../lib/ownership";

export const getInboxMessage = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/inbox/{messageId}",
		tags: ["Mailboxes"],
		summary: "Get full email message",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			messageId: z.string(),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);

		// Try local DB first — fast and avoids Gmail quota
		const local = await getEmailById(mailbox.id, input.messageId);
		if (local && mailbox.provider === "GOOGLE") {
			// Opening an email shows all of it: older copies were stored by a
			// parser that kept only the first body part, so read the full
			// message from Gmail and refresh the stored copy. Stored copy is
			// the fallback if Gmail is unreachable.
			try {
				const parsed = parseGmailMessage(
					(await getMessage(
						mailbox.accountId,
						local.id,
						"full",
					)) as Parameters<typeof parseGmailMessage>[0],
				);
				if (
					parsed.bodyHtml !== local.bodyHtml ||
					parsed.bodyText !== local.bodyText
				) {
					await updateEmailBody(local.id, {
						bodyHtml: parsed.bodyHtml,
						bodyText: parsed.bodyText,
					});
				}
				return {
					id: local.id,
					threadId: local.threadId,
					from: parsed.from || local.from,
					fromEmail: parsed.fromEmail || local.fromEmail,
					to: parsed.to || local.to,
					toEmail: parsed.toEmail,
					subject: parsed.subject || local.subject,
					snippet: local.snippet,
					bodyText: parsed.bodyText,
					bodyHtml: parsed.bodyHtml,
					date: local.internalDate.toISOString(),
					labelIds: local.labelIds,
					isUnread: local.isUnread,
					headers: parsed.headers,
				};
			} catch {
				// Fall through to the stored copy.
			}
		}
		if (local) {
			return {
				id: local.id,
				threadId: local.threadId,
				from: local.from,
				fromEmail: local.fromEmail,
				to: local.to,
				toEmail: local.fromEmail, // approximate; toEmail not stored separately
				subject: local.subject,
				snippet: local.snippet,
				bodyText: local.bodyText,
				bodyHtml: local.bodyHtml,
				date: local.internalDate.toISOString(),
				labelIds: local.labelIds,
				isUnread: local.isUnread,
				headers: {},
			};
		}

		// Fallback: fetch live over IMAP (window before the first sync completes)
		if (mailbox.provider === "IMAP") {
			const parsed = await imapProvider.getParsedMessage(
				mailbox.accountId,
				input.messageId,
			);
			return {
				...parsed,
				date: parsed.date.toISOString(),
				isUnread: !parsed.labelIds.includes("SEEN"),
			};
		}

		// Fallback: fetch live from Outlook Graph API
		if (mailbox.provider === "OUTLOOK") {
			const msg = await getOutlookMessage(
				mailbox.accountId,
				input.messageId,
			);

			const fromName =
				msg.from?.emailAddress?.name ??
				msg.from?.emailAddress?.address ??
				"";
			const fromEmail = msg.from?.emailAddress?.address ?? fromName;
			const toRecipient = msg.toRecipients?.[0];
			const to =
				toRecipient?.emailAddress?.name ??
				toRecipient?.emailAddress?.address ??
				"";
			const toEmail = toRecipient?.emailAddress?.address ?? "";

			const isHtml = msg.body?.contentType?.toLowerCase() === "html";
			const bodyHtml = isHtml ? (msg.body?.content ?? "") : "";
			const bodyText = isHtml ? "" : (msg.body?.content ?? "");

			const headers: Record<string, string> = {};
			for (const h of msg.internetMessageHeaders ?? []) {
				headers[h.name.toLowerCase()] = h.value;
			}

			return {
				id: msg.id,
				threadId: msg.conversationId ?? "",
				from: fromName,
				fromEmail,
				to,
				toEmail,
				subject: msg.subject ?? "(No subject)",
				snippet: msg.bodyPreview ?? "",
				bodyText,
				bodyHtml,
				date: msg.receivedDateTime,
				labelIds: msg.categories ?? [],
				isUnread: !msg.isRead,
				headers,
			};
		}

		// Fallback: fetch from Gmail (e.g. during initial sync or for scheduled/snoozed)
		const msg = await getMessage(
			mailbox.accountId,
			input.messageId,
			"full",
		);

		const parsed = parseGmailMessage(
			msg as Parameters<typeof parseGmailMessage>[0],
		);

		return {
			...parsed,
			date: parsed.date.toISOString(),
			isUnread: (msg.labelIds ?? []).includes("UNREAD"),
			labelIds: msg.labelIds ?? [],
		};
	});
