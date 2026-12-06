import { describe, expect, it } from "vitest";
import {
	describeLabelDeletion,
	planRuleChangesForLabelDeletion,
} from "./label-deletion";

const label = (name: string) => ({ type: "LABEL", fields: { label: name } });

describe("planRuleChangesForLabelDeletion", () => {
	const rules = [
		{ id: "r1", name: "2: FYI", actions: [label("2: FYI")] },
		{
			id: "r2",
			name: "Newsletters",
			actions: [label("2: fyi"), { type: "ARCHIVE" }],
		},
		{ id: "r3", name: "Finance", actions: [label("Finance")] },
		{ id: "r4", name: "Broken", actions: "not-an-array" },
	];

	it("deletes rules that only applied the label and trims the rest", () => {
		const plan = planRuleChangesForLabelDeletion(rules, "2: FYI");
		expect(plan.rulesToDelete).toEqual([{ id: "r1", name: "2: FYI" }]);
		expect(plan.rulesToEdit).toEqual([
			{ id: "r2", name: "Newsletters", remaining: [{ type: "ARCHIVE" }] },
		]);
	});

	it("leaves unrelated rules alone", () => {
		const plan = planRuleChangesForLabelDeletion(rules, "Nothing");
		expect(plan).toEqual({ rulesToDelete: [], rulesToEdit: [] });
	});
});

describe("describeLabelDeletion", () => {
	it("says the emails are kept and lists the rule changes", () => {
		const text = describeLabelDeletion({
			label: "2: FYI",
			emailCount: 4,
			plan: {
				rulesToDelete: [{ id: "r1", name: "2: FYI" }],
				rulesToEdit: [{ id: "r2", name: "Newsletters", remaining: [] }],
			},
		});
		expect(text).toContain('Delete the label "2: FYI"');
		expect(text).toContain(
			"removed from 4 emails; the emails themselves are kept",
		);
		expect(text).toContain(
			'Rules deleted (they only applied this label): "2: FYI"',
		);
		expect(text).toContain('"Newsletters"');
	});
});
