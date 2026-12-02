import { ORPCError } from "@orpc/server";
import {
	blockSender,
	listBlockedSenders,
	renameEmailOrganization,
	renameEmailSender,
	unblockSender,
} from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { verifyMailboxOwnership } from "../../mailboxes/lib/ownership";
import { listCategoryTabs } from "../lib/labels";

/** Empty string clears the custom name (back to the derived one). */
const customNameInput = z.string().trim().max(80);

/** Chat-list category tabs (built-in views, AI categories, rule labels). */
export const listCategories = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/conversation-categories",
		tags: ["Conversations"],
		summary: "List chat category tabs",
	})
	.input(z.object({ mailboxId: z.string() }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		return { categories: await listCategoryTabs(mailbox) };
	});

/** Rename a conversation (organization or person) for this user only. */
export const renameConversation = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/organizations/{organizationId}/rename",
		tags: ["Conversations"],
		summary: "Set a custom name for a conversation",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			organizationId: z.string(),
			name: customNameInput,
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const ok = await renameEmailOrganization(
			mailbox.id,
			input.organizationId,
			input.name || null,
		);
		if (!ok) {
			throw new ORPCError("NOT_FOUND", {
				message: "Conversation not found",
			});
		}
		return { success: true };
	});

/** Rename one sender address; the address itself never changes. */
export const renameSender = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/senders/{senderId}/rename",
		tags: ["Conversations"],
		summary: "Set a custom name for a sender",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			senderId: z.string(),
			name: customNameInput,
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const ok = await renameEmailSender(
			mailbox.id,
			input.senderId,
			input.name || null,
		);
		if (!ok) {
			throw new ORPCError("NOT_FOUND", { message: "Sender not found" });
		}
		return { success: true };
	});

const blockInput = z.object({
	mailboxId: z.string(),
	email: z.string().trim().toLowerCase().email().max(320),
});

/**
 * Block a sender: hides their conversations and moves their future mail to
 * Spam in the provider (via the history sync). Existing mail is kept.
 */
export const blockSenderProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/blocked-senders",
		tags: ["Conversations"],
		summary: "Block a sender",
	})
	.input(blockInput)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		if (input.email === mailbox.email.toLowerCase()) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You can't block your own address.",
			});
		}
		await blockSender(mailbox.id, input.email);
		return { success: true };
	});

export const unblockSenderProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/blocked-senders/unblock",
		tags: ["Conversations"],
		summary: "Unblock a sender",
	})
	.input(blockInput)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		await unblockSender(mailbox.id, input.email);
		return { success: true };
	});

export const listBlockedSendersProcedure = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/blocked-senders",
		tags: ["Conversations"],
		summary: "List blocked senders",
	})
	.input(z.object({ mailboxId: z.string() }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const rows = await listBlockedSenders(mailbox.id);
		return {
			blocked: rows.map((r) => ({
				email: r.email,
				blockedAt: r.createdAt.toISOString(),
			})),
		};
	});
