import { tool } from "@repo/ai";
import { z } from "zod";
import {
	createLabel as createGmailLabel,
	listLabels as listGmailLabels,
} from "../../mailboxes/lib/gmail-client";
import { labelColorForName } from "../../mailboxes/lib/label-colors";
import {
	deleteLabelForMailbox,
	findUserLabel,
} from "../../mailboxes/lib/label-management";
import {
	backfillRuleForMailbox,
	createRuleForMailbox,
	deleteRuleForMailbox,
	setRuleEnabledForMailbox,
} from "../../mailboxes/lib/rule-management";
import { compileRulesFromPrompt } from "../../mailboxes/procedures/compile-rules";
import { CreateRuleSchema } from "../../mailboxes/types";

/**
 * Automation-rule tools for the chat agents. Opt-in (the Telegram agent turns
 * them on): the web assistant keeps sending users to the Rule Assistant page.
 *
 * Risky ones are marked `needsApproval`, so each front end confirms them its
 * own way (Yes/Cancel buttons on Telegram).
 */

/** Turn an error into something a user can act on (the API says just "Not Found"). */
const reasonOf = (error: unknown) => {
	const message = error instanceof Error ? error.message : "";
	if (!message) {
		return "Something went wrong.";
	}
	return /^not found$/i.test(message)
		? "I couldn't find that. It may already have been removed."
		: message;
};

export const proposeRulesInput = z.object({
	description: z
		.string()
		.min(5)
		.max(2000)
		.describe(
			"Plain-English description of ALL the rules wanted, in the user's own words plus any context you gathered. Several rules can be described at once.",
		),
});

export const createRulesInput = z.object({
	rules: z
		.array(CreateRuleSchema)
		.min(1)
		.max(8)
		.describe(
			"Rules exactly as returned by proposeRules. Do not invent or change fields.",
		),
});

export const createLabelInput = z.object({
	label: z
		.string()
		.min(1)
		.max(100)
		.describe(
			"The new label name (the user may call it a level or folder).",
		),
});

export const deleteLabelInput = z.object({
	label: z
		.string()
		.min(1)
		.describe("The exact label name, as listed by listLabels."),
});

export const toggleRuleInput = z.object({
	ruleId: z.string().describe("The id from listActiveRules."),
	enabled: z.boolean(),
});

export const deleteRuleInput = z.object({
	ruleId: z.string().describe("The id from listActiveRules."),
});

export const applyRulesInput = z.object({
	ruleIds: z
		.array(z.string())
		.min(1)
		.max(5)
		.describe(
			"Ids of rules (from listActiveRules) to run on existing mail.",
		),
	windowMonths: z
		.union([z.literal(1), z.literal(3)])
		.describe("How far back to apply them: 1 or 3 months."),
});

export function createRuleTools({
	userId,
	mailbox,
	mailboxId,
}: {
	userId: string;
	mailbox: { id: string; accountId: string; provider: string };
	mailboxId: string;
}) {
	return {
		proposeRules: tool({
			description:
				"Draft one or more automation rules from a plain-English description. Read-only: nothing is saved. Show the user the drafted rules, then call createRules.",
			inputSchema: proposeRulesInput,
			execute: async ({ description }) => {
				try {
					const { rules } = await compileRulesFromPrompt(description);
					if (rules.length === 0) {
						return {
							success: false as const,
							error: "I couldn't turn that into a rule. Ask the user what the rule should match and what it should do.",
						};
					}
					return { success: true as const, rules };
				} catch (error) {
					return { success: false as const, error: reasonOf(error) };
				}
			},
		}),
		createRules: tool({
			description:
				"Save rules the user approved (several at once). The user confirms first. Use rules exactly as returned by proposeRules.",
			inputSchema: createRulesInput,
			needsApproval: true,
			execute: async ({ rules }) => {
				const created: Array<{ id: string; name: string }> = [];
				const failed: Array<{ name: string; reason: string }> = [];
				for (const rule of rules) {
					try {
						const { rule: saved } = await createRuleForMailbox(
							userId,
							mailboxId,
							rule,
						);
						created.push({ id: saved.id, name: saved.name });
					} catch (error) {
						failed.push({
							name: rule.name,
							reason: reasonOf(error),
						});
					}
				}
				if (created.length === 0) {
					return {
						success: false as const,
						error: failed
							.map((f) => `${f.name}: ${f.reason}`)
							.join("; "),
					};
				}
				return {
					success: true as const,
					created,
					failed,
					summary: `Created ${created.length} rule${created.length === 1 ? "" : "s"}: ${created
						.map((c) => c.name)
						.join(", ")}.${
						failed.length
							? ` Couldn't create: ${failed.map((f) => `${f.name} (${f.reason})`).join("; ")}.`
							: ""
					}`,
				};
			},
		}),
		toggleRule: tool({
			description:
				"Turn an existing rule on or off. Reversible, runs immediately.",
			inputSchema: toggleRuleInput,
			execute: async ({ ruleId, enabled }) => {
				try {
					const { rule } = await setRuleEnabledForMailbox(
						userId,
						mailboxId,
						ruleId,
						enabled,
					);
					return { success: true as const, name: rule.name, enabled };
				} catch (error) {
					return { success: false as const, error: reasonOf(error) };
				}
			},
		}),
		deleteRule: tool({
			description:
				"Delete a rule permanently. The user confirms first. Get the id from listActiveRules.",
			inputSchema: deleteRuleInput,
			needsApproval: true,
			execute: async ({ ruleId }) => {
				try {
					await deleteRuleForMailbox(userId, mailboxId, ruleId);
					return { success: true as const };
				} catch (error) {
					return { success: false as const, error: reasonOf(error) };
				}
			},
		}),
		createLabel: tool({
			description:
				"Create a new, empty label (the user may call it a level or folder). Reversible and runs immediately. To also file mail into it automatically, follow up with proposeRules/createRules.",
			inputSchema: createLabelInput,
			execute: async ({ label }) => {
				try {
					const name = label.trim();
					if (mailbox.provider !== "GOOGLE") {
						// Outlook/IMAP create the label the first time it is applied.
						return {
							success: true as const,
							summary: `The label "${name}" will be created the first time it is applied to an email.`,
						};
					}
					const existing = (await listGmailLabels(
						mailbox.accountId,
					)) as { name: string }[];
					if (
						existing.some(
							(l) => l.name.toLowerCase() === name.toLowerCase(),
						)
					) {
						return {
							success: true as const,
							summary: `The label "${name}" already exists.`,
						};
					}
					await createGmailLabel(
						mailbox.accountId,
						name,
						labelColorForName(name),
					);
					return {
						success: true as const,
						summary: `Created the label "${name}".`,
					};
				} catch (error) {
					return { success: false as const, error: reasonOf(error) };
				}
			},
		}),
		deleteLabel: tool({
			description:
				"Delete a label (the user may call it a level or folder). The emails are NOT deleted; they just lose the label. Rules that only existed to apply the label are deleted too. The user confirms first. Use the exact label name from listLabels.",
			inputSchema: deleteLabelInput,
			needsApproval: true,
			execute: async ({ label }) => {
				try {
					const found = await findUserLabel(mailbox, label);
					if (!("name" in found)) {
						return {
							success: false as const,
							error: `No label named "${label}". Existing labels: ${found.suggestions.join(", ")}.`,
						};
					}
					const result = await deleteLabelForMailbox(
						userId,
						mailbox,
						found.name,
					);
					return {
						success: true as const,
						summary: `Deleted the label "${found.name}" (removed from ${result.emailsUnlabelled} email${result.emailsUnlabelled === 1 ? "" : "s"}; the emails are kept).${
							result.rulesDeleted
								? ` ${result.rulesDeleted} rule${result.rulesDeleted === 1 ? "" : "s"} deleted.`
								: ""
						}${
							result.rulesEdited
								? ` ${result.rulesEdited} rule${result.rulesEdited === 1 ? "" : "s"} no longer apply it.`
								: ""
						}`,
					};
				} catch (error) {
					return { success: false as const, error: reasonOf(error) };
				}
			},
		}),
		applyRulesToExistingMail: tool({
			description:
				"Run existing rules over mail already in the inbox (last 1 or 3 months, the newest 500 inbox emails per rule). The user confirms first. Offer this after creating rules.",
			inputSchema: applyRulesInput,
			needsApproval: true,
			execute: async ({ ruleIds, windowMonths }) => {
				if (mailbox.provider === "IMAP") {
					return {
						success: false as const,
						error: "Applying rules to existing mail isn't supported for IMAP mailboxes yet. New mail will be handled automatically.",
					};
				}
				const lines: string[] = [];
				for (const ruleId of ruleIds) {
					try {
						const r = await backfillRuleForMailbox(
							userId,
							mailboxId,
							ruleId,
							windowMonths,
						);
						lines.push(
							`${r.applied} email${r.applied === 1 ? "" : "s"} updated (${r.processed} checked${r.status === "running" ? ", still running in the background" : ""})`,
						);
					} catch (error) {
						lines.push(`failed: ${reasonOf(error)}`);
					}
				}
				return { success: true as const, summary: lines.join("; ") };
			},
		}),
	};
}
