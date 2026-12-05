/**
 * Customized Rules library: the predefined rules in rule-templates.ts, turned
 * on and off per mailbox. A library rule is an ordinary `Rule` row (same
 * engine, same execution log), linked to its template by name — rule names
 * are already unique per mailbox. Turning a rule off only sets
 * `enabled = false`; the row (and the user's settings, such as a VIP list)
 * stays, and nothing already done to mail is undone.
 *
 * Pure helpers only (no DB), so they can be unit-tested.
 */

import { RULE_TEMPLATES, type RuleTemplate } from "../rule-templates";
import type { CreateRuleInput, RuleAction, RuleCondition } from "../types";

export type MailProviderKind = "GOOGLE" | "OUTLOOK" | "IMAP";

/** Added to library rules that archive or mark mail read, so important mail is never hidden. */
export const IMPORTANT_MAIL_EXCLUSION =
	"It is not a security alert, password reset, sign-in or verification code, bank or account statement, bill, invoice, receipt, payment, or tax email.";

const MOVING_OR_HIDING = new Set(["ARCHIVE", "MARK_READ"]);

export function findTemplate(id: string): RuleTemplate | undefined {
	return RULE_TEMPLATES.find((t) => t.id === id);
}

/** The mailbox rule a template turned into, matched by name (case-insensitive). */
export function findLibraryRule<T extends { name: string }>(
	rules: T[],
	template: RuleTemplate,
): T | undefined {
	const name = template.rule.name.trim().toLowerCase();
	return rules.find((r) => r.name.trim().toLowerCase() === name);
}

const EMAIL_RE = /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/**
 * Cleans a user-entered sender list: lowercases, accepts full addresses and
 * domains ("@acme.com" or "acme.com", stored as "@acme.com"), drops
 * duplicates. Returns the valid entries and the ones it couldn't read.
 */
export function normalizeSenders(entries: string[]): {
	senders: string[];
	invalid: string[];
} {
	const senders: string[] = [];
	const invalid: string[] = [];
	for (const raw of entries) {
		const value = raw
			.trim()
			.toLowerCase()
			.replace(/^mailto:/, "");
		if (!value) {
			continue;
		}
		let normalized: string | null = null;
		if (value.startsWith("@") && DOMAIN_RE.test(value.slice(1))) {
			normalized = value;
		} else if (EMAIL_RE.test(value)) {
			normalized = value;
		} else if (DOMAIN_RE.test(value)) {
			normalized = `@${value}`;
		}
		if (!normalized) {
			invalid.push(raw.trim());
		} else if (!senders.includes(normalized)) {
			senders.push(normalized);
		}
	}
	return { senders, invalid };
}

/**
 * True if `fromEmail` is one of `senders`: an exact address, or an address
 * at a listed domain or one of its subdomains.
 */
export function senderMatches(fromEmail: string, senders: string[]): boolean {
	const from = fromEmail.trim().toLowerCase();
	const at = from.lastIndexOf("@");
	if (at < 1) {
		return false;
	}
	const domain = from.slice(at + 1);
	return senders.some((entry) => {
		const s = entry.trim().toLowerCase();
		if (!s) {
			return false;
		}
		if (s.startsWith("@")) {
			const d = s.slice(1);
			return domain === d || domain.endsWith(`.${d}`);
		}
		return from === s;
	});
}

/** The rule saved when a library rule is first turned on. */
export function buildLibraryRuleInput(
	template: RuleTemplate,
	senders: string[] = [],
): CreateRuleInput {
	const actions = template.rule.actions;
	let condition: RuleCondition;
	if (template.needsSenders) {
		condition = { static: { fromAny: senders } };
	} else {
		const hides =
			template.category !== "Security" &&
			actions.some((a) => MOVING_OR_HIDING.has(a.type));
		const instructions = template.rule.condition.aiInstructions ?? "";
		condition = {
			...template.rule.condition,
			aiInstructions:
				hides && !instructions.includes(IMPORTANT_MAIL_EXCLUSION)
					? `${instructions} ${IMPORTANT_MAIL_EXCLUSION}`.trim()
					: instructions,
		};
	}
	return { name: template.rule.name, condition, actions, enabled: true };
}

/** The sender list stored on a rule's condition, if any. */
export function sendersOf(condition: unknown): string[] {
	const list = (condition as RuleCondition | null)?.static?.fromAny;
	return Array.isArray(list)
		? list.filter((s): s is string => typeof s === "string")
		: [];
}

export function describeAction(
	action: RuleAction,
	provider?: MailProviderKind,
): string {
	switch (action.type) {
		case "LABEL": {
			const label = action.fields?.label ?? "";
			if (provider === "OUTLOOK") {
				return `Adds the "${label}" category`;
			}
			if (provider === "IMAP") {
				return `Files a copy in the "${label}" folder`;
			}
			return `Applies the "${label}" label`;
		}
		case "ARCHIVE":
			return provider === "GOOGLE" || !provider
				? "Archives it (removes it from the inbox; nothing is deleted)"
				: "Moves it to the Archive folder (nothing is deleted)";
		case "MARK_READ":
			return "Marks it as read";
		default:
			return action.type;
	}
}

export interface ProviderSupport {
	/** Rules run on their own as new mail arrives. */
	automatic: boolean;
	note: string;
}

/** What the mailbox's provider can do with library rules. */
export function providerSupport(provider: MailProviderKind): ProviderSupport {
	switch (provider) {
		case "GOOGLE":
			return {
				automatic: true,
				note: "Runs automatically on new Gmail mail. Labels are created in Gmail if they don't exist yet.",
			};
		case "OUTLOOK":
			return {
				automatic: true,
				note: "Runs automatically on new Outlook mail. Labels become Outlook categories; archiving moves mail to the Archive folder.",
			};
		default:
			return {
				automatic: false,
				note: 'IMAP mailboxes don\'t run rules automatically as mail arrives. Use "Run rules on recent mail" or "Apply to past mail" to apply them. Labels become folders; archiving moves mail to the Archive folder.',
			};
	}
}

export interface LibraryRuleView {
	id: string;
	name: string;
	description: string;
	category: RuleTemplate["category"];
	icon: string;
	/** Labels this rule applies. */
	labels: string[];
	/** What the rule does to each matching email. */
	actions: string[];
	/** The kind of email it looks for. */
	detects: string;
	whenEnabled: string;
	whenDisabled: string;
	needsSenders: RuleTemplate["needsSenders"] | null;
	enabled: boolean;
	ruleId: string | null;
	senders: string[];
}

export function libraryView(
	template: RuleTemplate,
	rule: { id: string; enabled: boolean; condition: unknown } | undefined,
	provider: MailProviderKind,
): LibraryRuleView {
	const actions = template.rule.actions;
	const actionText = actions.map((a) => describeAction(a, provider));
	const joined = actionText
		.map((a, i) => (i === 0 ? a : a.charAt(0).toLowerCase() + a.slice(1)))
		.join(" and ");
	return {
		id: template.id,
		name: template.name,
		description: template.description,
		category: template.category,
		icon: template.icon,
		labels: actions
			.filter((a) => a.type === "LABEL" && a.fields?.label)
			.map((a) => a.fields?.label as string),
		actions: actionText,
		detects: template.needsSenders
			? "Emails from the addresses and domains you list — nothing else."
			: (template.rule.condition.aiInstructions ?? ""),
		whenEnabled: `New matching emails: ${joined.charAt(0).toLowerCase()}${joined.slice(1)}.`,
		whenDisabled:
			"New matching emails are left as they are. Nothing already done to earlier emails is undone.",
		needsSenders: template.needsSenders ?? null,
		enabled: rule?.enabled ?? false,
		ruleId: rule?.id ?? null,
		senders: rule ? sendersOf(rule.condition) : [],
	};
}

/**
 * Keeps a rule's sender list when it's edited by a client that doesn't know
 * about it (the general rule editors send from/to/subject only). Without
 * this, a VIP rule edited elsewhere would lose its list — and a rule with no
 * conditions matches every email.
 */
export function withPreservedSenders(
	previous: unknown,
	next: RuleCondition | undefined,
): RuleCondition | undefined {
	const senders = sendersOf(previous);
	if (!next || senders.length === 0 || next.static?.fromAny !== undefined) {
		return next;
	}
	return { ...next, static: { ...(next.static ?? {}), fromAny: senders } };
}

const MOVING_ACTIONS = new Set(["ARCHIVE", "MARK_SPAM"]);

/**
 * Runs rules that move a message (archive, spam) after all the others. On
 * Outlook and IMAP a move changes the message's id, so a label rule running
 * after an archive rule would fail; this way every enabled rule gets its
 * turn. Otherwise keeps the original order (Array.sort is stable).
 */
export function orderRulesForExecution<T extends { actions: unknown }>(
	rules: T[],
): T[] {
	const moves = (rule: T) =>
		Array.isArray(rule.actions) &&
		rule.actions.some(
			(a) =>
				!!a &&
				typeof a === "object" &&
				MOVING_ACTIONS.has(String((a as { type?: unknown }).type)),
		);
	return [...rules].sort((a, b) => Number(moves(a)) - Number(moves(b)));
}
