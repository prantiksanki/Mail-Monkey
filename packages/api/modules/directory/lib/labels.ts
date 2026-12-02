import { db, getRulesByMailboxId } from "@repo/database";
import { resolveLabelNameToId } from "../../mailboxes/lib/label-resolver";
import { labelNamesFromActions } from "../../mailboxes/lib/rule-labels";
import { AI_CATEGORIES, type AiCategory } from "./conversation-filters";

interface MailboxRef {
	id: string;
	accountId: string;
	provider: string;
}

export interface CategoryTab {
	/** Filter key passed back to `directory.conversations`. */
	key: string;
	label: string;
	kind: "system" | "category" | "rule";
}

/**
 * Values a label is stored under on email rows: its name, plus the Gmail
 * label id (rows synced from Gmail hold ids like "Label_12").
 */
export async function labelMatchValues(
	mailbox: MailboxRef,
	name: string,
): Promise<string[]> {
	const values = [name];
	if (mailbox.provider === "GOOGLE") {
		try {
			const id = await resolveLabelNameToId(mailbox.accountId, name);
			if (id) {
				values.push(id);
			}
		} catch {
			// Name-only matching still covers labels mirrored by the rule engine.
		}
	}
	return values;
}

/**
 * Chat-list tabs: All, Inbox, Unread, Important, the AI categories that have
 * mail, then every label a rule creates (so a new rule's label shows up
 * immediately). Nothing is hard-coded beyond the built-in views.
 */
export async function listCategoryTabs(
	mailbox: MailboxRef,
): Promise<CategoryTab[]> {
	const [rules, categories] = await Promise.all([
		getRulesByMailboxId({ mailboxId: mailbox.id }),
		db.email.groupBy({
			by: ["category"],
			where: { mailboxId: mailbox.id, category: { not: null } },
			_count: { _all: true },
		}),
	]);

	const tabs: CategoryTab[] = [
		{ key: "all", label: "All", kind: "system" },
		{ key: "inbox", label: "Inbox", kind: "system" },
		{ key: "unread", label: "Unread", kind: "system" },
		{ key: "important", label: "Important", kind: "system" },
	];
	const present = new Set(
		categories.filter((c) => c._count._all > 0).map((c) => c.category),
	);
	for (const [key, label] of Object.entries(AI_CATEGORIES)) {
		if (present.has(key as AiCategory)) {
			tabs.push({ key: `category:${key}`, label, kind: "category" });
		}
	}
	const seen = new Set<string>();
	for (const rule of rules) {
		for (const name of labelNamesFromActions(rule.actions)) {
			const lower = name.toLowerCase();
			if (!seen.has(lower)) {
				seen.add(lower);
				tabs.push({ key: `label:${name}`, label: name, kind: "rule" });
			}
		}
	}
	return tabs;
}
