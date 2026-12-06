import type { FeatureVisual } from "@marketing/home/components/feature-showcase-data";

export interface MockRow {
	name: string;
	tag: string;
}

/** Short rows for the card mockups, taken from the example cards of a page. */
export function toMockRows(...visuals: FeatureVisual[]): MockRow[] {
	const rows = visuals.flatMap((visual) => {
		if (visual.type === "inbox") {
			return visual.rows.map((row) => ({
				name: row.from,
				tag: row.label,
			}));
		}
		if (visual.type === "agenda") {
			return visual.items.map((item) => ({
				name: item.what,
				tag: item.tag,
			}));
		}
		if (visual.type === "tools") {
			return visual.tools.map((tool) => ({
				name: tool.name,
				tag: tool.status,
			}));
		}
		return [];
	});
	const unique = new Map(rows.map((row) => [row.name, row]));
	return [...unique.values()].slice(0, 4);
}
