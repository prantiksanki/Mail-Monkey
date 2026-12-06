import { ORPCError } from "@orpc/client";
import {
	createRuleBackfillRun,
	createRule as createRuleQuery,
	deleteRule as deleteRuleQuery,
	findRuleByNameInMailbox,
	getActiveRuleBackfillRun,
	getRulesByMailboxId,
	toggleRuleEnabled,
} from "@repo/database";
import { logger } from "@repo/logs";
import { canCreateRule } from "@repo/payments/lib/plan-limits";
import type { z } from "zod";
import { resolveUserPlan } from "../../payments/lib/resolve-plan";
import type { CreateRuleSchema } from "../types";
import { getMailProvider } from "./mail-provider";
import { verifyMailboxOwnership, verifyRuleOwnership } from "./ownership";
import {
	buildBackfillQuery,
	getBackfillWindow,
	processRuleBackfillRun,
} from "./rule-backfill";
import { labelNamesFromActions } from "./rule-labels";
import { invalidateRuleSuggestionsCache } from "./rule-suggestions";

/**
 * Rule create/toggle/delete/backfill, shared by the web procedures and the
 * Telegram agent so both enforce the same plan limits, name uniqueness and
 * provider-label cleanup.
 */

export type CreateRuleData = z.infer<typeof CreateRuleSchema>;

export async function createRuleForMailbox(
	userId: string,
	mailboxId: string,
	data: CreateRuleData,
) {
	await verifyMailboxOwnership(mailboxId, userId);

	const planId = await resolveUserPlan(userId);
	const currentRules = await getRulesByMailboxId({ mailboxId });
	if (!canCreateRule(planId, currentRules.length)) {
		throw new ORPCError("FORBIDDEN", {
			message:
				"You've reached the limit for rules on this mailbox. Upgrade to a higher plan for more rules.",
		});
	}

	// Unique rule names per mailbox (case-insensitive).
	const existingRule = await findRuleByNameInMailbox({
		mailboxId,
		name: data.name,
	});
	if (existingRule) {
		throw new ORPCError("CONFLICT", {
			message: "This rule is already exists.",
		});
	}

	// Multiple rules may intentionally share one label (e.g. newsletters from
	// many senders), so label uniqueness is not enforced.
	const rule = await createRuleQuery({
		mailboxId,
		name: data.name,
		condition: data.condition,
		actions: data.actions,
		enabled: data.enabled,
	});
	invalidateRuleSuggestionsCache(mailboxId);
	return { rule };
}

export async function setRuleEnabledForMailbox(
	userId: string,
	mailboxId: string,
	ruleId: string,
	enabled: boolean,
) {
	await verifyRuleOwnership(ruleId, mailboxId, userId);
	const rule = await toggleRuleEnabled({ id: ruleId, enabled });
	invalidateRuleSuggestionsCache(mailboxId);
	return { rule };
}

export async function deleteRuleForMailbox(
	userId: string,
	mailboxId: string,
	ruleId: string,
) {
	const rule = await verifyRuleOwnership(ruleId, mailboxId, userId);
	const mailbox = await verifyMailboxOwnership(mailboxId, userId);

	// Label names this rule applies. A provider label is only removed when NO
	// other rule still applies the same name — labels can be shared.
	const ruleLabels = labelNamesFromActions(rule.actions);

	await deleteRuleQuery(ruleId);
	invalidateRuleSuggestionsCache(mailboxId);

	if (ruleLabels.length > 0) {
		const remaining = await getRulesByMailboxId({ mailboxId });
		const stillUsed = new Set(
			remaining
				.flatMap((r) => labelNamesFromActions(r.actions))
				.map((l) => l.toLowerCase()),
		);

		const provider = getMailProvider(mailbox.provider);
		for (const label of ruleLabels) {
			if (stillUsed.has(label.toLowerCase())) {
				continue;
			}
			// Best-effort: failing to delete the provider label must not fail
			// the rule deletion the user already asked for.
			try {
				await provider.deleteLabel(mailbox.accountId, label);
			} catch (error) {
				logger.warn("[delete-rule] Failed to delete provider label", {
					mailboxId,
					label,
					error:
						error instanceof Error ? error.message : String(error),
				});
			}
		}
	}

	return { success: true as const };
}

export type BackfillSummary = {
	status: "completed" | "failed" | "running";
	processed: number;
	matched: number;
	applied: number;
};

/**
 * Apply one rule to the last `windowMonths` of mail and wait for it (bounded).
 * The web UI polls chunk by chunk; here we drive the same chunked worker in a
 * loop until it finishes or the time budget is spent.
 */
export async function backfillRuleForMailbox(
	userId: string,
	mailboxId: string,
	ruleId: string,
	windowMonths: 1 | 3,
	budgetMs = 45_000,
): Promise<BackfillSummary> {
	const rule = await verifyRuleOwnership(ruleId, mailboxId, userId);

	let run = await getActiveRuleBackfillRun(mailboxId, ruleId);
	if (!run) {
		const { windowStart, windowEnd } = getBackfillWindow(windowMonths);
		run = await createRuleBackfillRun({
			mailboxId,
			ruleId: rule.id,
			status: "pending",
			windowMonths,
			windowStart,
			windowEnd,
			query: buildBackfillQuery(windowStart, windowEnd),
		});
	}

	if (!run) {
		throw new Error("Could not start applying the rule to existing mail.");
	}

	const deadline = Date.now() + budgetMs;
	let current = run;
	while (
		current.status !== "completed" &&
		current.status !== "failed" &&
		Date.now() < deadline
	) {
		const next = await processRuleBackfillRun(current.id);
		if (!next) {
			break; // run was removed underneath us
		}
		current = next;
	}

	return {
		status:
			current.status === "completed" || current.status === "failed"
				? current.status
				: "running",
		processed: current.processedCount,
		matched: current.matchedCount,
		applied: current.appliedCount,
	};
}
