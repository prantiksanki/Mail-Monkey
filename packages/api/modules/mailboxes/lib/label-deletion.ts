/**
 * Pure planning for "delete this label". The sidebar lists labels that rules
 * apply, so removing a label means removing it from those rules too: a rule
 * whose only job was to apply the label is deleted, and a rule that does other
 * things as well just loses its LABEL action.
 */

type RuleLike = { id: string; name: string; actions: unknown };

export type LabelDeletionPlan = {
	rulesToDelete: Array<{ id: string; name: string }>;
	rulesToEdit: Array<{ id: string; name: string; remaining: unknown[] }>;
};

const labelOf = (action: unknown): string | null => {
	if (
		action &&
		typeof action === "object" &&
		(action as { type?: unknown }).type === "LABEL"
	) {
		const label = (action as { fields?: { label?: unknown } }).fields
			?.label;
		return typeof label === "string" ? label.trim() : null;
	}
	return null;
};

export function planRuleChangesForLabelDeletion(
	rules: RuleLike[],
	labelName: string,
): LabelDeletionPlan {
	const target = labelName.trim().toLowerCase();
	const plan: LabelDeletionPlan = { rulesToDelete: [], rulesToEdit: [] };

	for (const rule of rules) {
		const actions = Array.isArray(rule.actions) ? rule.actions : [];
		const remaining = actions.filter(
			(a) => labelOf(a)?.toLowerCase() !== target,
		);
		if (remaining.length === actions.length) {
			continue; // this rule doesn't apply the label
		}
		if (remaining.length === 0) {
			plan.rulesToDelete.push({ id: rule.id, name: rule.name });
		} else {
			plan.rulesToEdit.push({ id: rule.id, name: rule.name, remaining });
		}
	}
	return plan;
}

/** Human summary of what deleting a label will do, for the confirm message. */
export function describeLabelDeletion(input: {
	label: string;
	emailCount: number;
	plan: LabelDeletionPlan;
}): string {
	const { label, emailCount, plan } = input;
	const lines = [
		`Delete the label "${label}". It is removed from ${emailCount} email${emailCount === 1 ? "" : "s"}; the emails themselves are kept.`,
	];
	if (plan.rulesToDelete.length) {
		lines.push(
			`Rules deleted (they only applied this label): ${plan.rulesToDelete.map((r) => `"${r.name}"`).join(", ")}.`,
		);
	}
	if (plan.rulesToEdit.length) {
		lines.push(
			`Rules that keep working but stop applying it: ${plan.rulesToEdit.map((r) => `"${r.name}"`).join(", ")}.`,
		);
	}
	return lines.join("\n");
}
