import { ORPCError } from "@orpc/client";
import {
	createRule as createRuleQuery,
	getRulesByMailboxId,
	updateRule as updateRuleQuery,
} from "@repo/database";
import { logger } from "@repo/logs";
import {
	canCreateRule,
	canUseRuleEngine,
} from "@repo/payments/lib/plan-limits";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import { resolveUserPlan } from "../../payments/lib/resolve-plan";
import { verifyMailboxOwnership } from "../lib/ownership";
import {
	buildLibraryRuleInput,
	findLibraryRule,
	findTemplate,
	libraryView,
	type MailProviderKind,
	normalizeSenders,
	providerSupport,
	sendersOf,
} from "../lib/rule-library";
import { invalidateRuleSuggestionsCache } from "../lib/rule-suggestions";
import { RULE_TEMPLATE_CATEGORIES, RULE_TEMPLATES } from "../rule-templates";
import type { RuleCondition } from "../types";

/**
 * The Customized Rules library for a mailbox: every predefined rule with its
 * on/off state and settings, plus what this mailbox's provider supports.
 */
export const listRuleLibrary = protectedProcedure
	.route({
		method: "GET",
		path: "/mailboxes/{mailboxId}/rules/library",
		tags: ["Mailboxes"],
		summary: "List the Customized Rules library",
	})
	.input(z.object({ mailboxId: z.string() }))
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const provider = mailbox.provider as MailProviderKind;
		const [rules, planId] = await Promise.all([
			getRulesByMailboxId({ mailboxId: input.mailboxId }),
			resolveUserPlan(context.user.id),
		]);
		return {
			provider,
			support: providerSupport(provider),
			planAllowsRules: canUseRuleEngine(planId),
			categories: RULE_TEMPLATE_CATEGORIES.filter((c) => c !== "All"),
			rules: RULE_TEMPLATES.map((t) =>
				libraryView(t, findLibraryRule(rules, t), provider),
			),
		};
	});

/**
 * Turns a library rule on or off, and/or saves its sender list. ON creates
 * the rule the first time and re-enables it after that; OFF only disables
 * it — the rule and its settings are kept, and nothing already done to mail
 * is reversed. Takes effect for the next email the engine processes.
 */
export const setRuleLibraryRule = protectedProcedure
	.route({
		method: "PUT",
		path: "/mailboxes/{mailboxId}/rules/library/{templateId}",
		tags: ["Mailboxes"],
		summary: "Turn a Customized Rules library rule on or off",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			templateId: z.string().max(100),
			enabled: z.boolean(),
			senders: z.array(z.string().max(254)).max(200).optional(),
		}),
	)
	.handler(async ({ input, context }) => {
		const template = findTemplate(input.templateId);
		if (!template) {
			throw new ORPCError("NOT_FOUND", { message: "Unknown rule" });
		}
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		const provider = mailbox.provider as MailProviderKind;
		const rules = await getRulesByMailboxId({ mailboxId: input.mailboxId });
		const existing = findLibraryRule(rules, template);

		let senders: string[] | undefined;
		if (input.senders !== undefined) {
			const { senders: clean, invalid } = normalizeSenders(input.senders);
			if (invalid.length > 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: `These aren't email addresses or domains: ${invalid.slice(0, 5).join(", ")}`,
				});
			}
			senders = clean;
		}
		if (template.needsSenders && input.enabled) {
			const effective = senders ?? sendersOf(existing?.condition);
			if (effective.length === 0) {
				throw new ORPCError("BAD_REQUEST", {
					message: `Add at least one address or domain to turn on "${template.name}".`,
				});
			}
		}

		let rule = existing;
		if (existing) {
			let condition: RuleCondition | undefined;
			if (template.needsSenders && senders !== undefined) {
				// The list is the whole condition for these rules — a copy made
				// before this existed may carry AI instructions; drop them so
				// listed senders always match.
				const previous = (existing.condition ?? {}) as RuleCondition;
				condition = {
					static: { ...(previous.static ?? {}), fromAny: senders },
				};
			}
			rule = await updateRuleQuery({
				id: existing.id,
				enabled: input.enabled,
				...(condition && { condition }),
			});
		} else if (
			input.enabled ||
			(template.needsSenders && senders?.length)
		) {
			const planId = await resolveUserPlan(context.user.id);
			if (!canCreateRule(planId, rules.length)) {
				throw new ORPCError("FORBIDDEN", {
					message:
						"You've reached the limit for rules on this mailbox. Upgrade to a higher plan for more rules.",
				});
			}
			const data = buildLibraryRuleInput(template, senders);
			rule = await createRuleQuery({
				mailboxId: input.mailboxId,
				name: data.name,
				condition: data.condition,
				actions: data.actions,
				enabled: input.enabled,
			});
		}
		invalidateRuleSuggestionsCache(input.mailboxId);
		logger.info("[rule-library] Rule updated", {
			mailboxId: input.mailboxId,
			templateId: template.id,
			enabled: input.enabled,
			created: !existing && !!rule,
		});

		return { rule: libraryView(template, rule, provider) };
	});
