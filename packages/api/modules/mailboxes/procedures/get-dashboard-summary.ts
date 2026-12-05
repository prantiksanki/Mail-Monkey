import {
	getDashboardSummary,
	getEmailsReceivedByDay,
	getMailboxStats,
} from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { buildAiInsightSentence } from "../lib/dashboard-insight";
import { verifyMailboxOwnership } from "../lib/ownership";

export const getDashboardSummaryProcedure = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/dashboard/summary",
		tags: ["Mailboxes"],
		summary:
			"Get Dashboard summary (Inbox Zero, Priority, categories, top senders, AI insight)",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			/** The viewer's offset from UTC, for day boundaries. */
			tzOffsetMinutes: z.coerce
				.number()
				.int()
				.min(-840)
				.max(840)
				.default(0),
		}),
	)
	.handler(async ({ input, context }) => {
		await verifyMailboxOwnership(input.mailboxId, context.user.id);

		const [summary, mailboxStats, receivedByDay] = await Promise.all([
			getDashboardSummary(input.mailboxId),
			getMailboxStats(input.mailboxId),
			getEmailsReceivedByDay(input.mailboxId, input.tzOffsetMinutes),
		]);

		return {
			...summary,
			receivedByDay,
			aiInsight: buildAiInsightSentence(mailboxStats.actionsBreakdown24h),
		};
	});
