import { z } from "zod";
import {
	CANVAS,
	DEFAULT_SELECTIONS,
	FIELDS,
	GROUPS,
	LAYERS,
	type StudioField,
	type StudioOption,
} from "./catalog";

/**
 * Avatar Studio settings and rendering. Pure (no I/O): the web editor
 * imports it for the live preview, the server uses it to render the saved
 * PNG, and the Flutter app follows the same rules with the catalog it
 * downloads (apps/mobile/lib/features/settings/avatar_studio/compose.dart;
 * kept identical by the shared fixture test).
 */

export const STUDIO_VERSION = 1;
/** `expression` value once eyes/brows/mouth no longer match a preset. */
export const CUSTOM_EXPRESSION = "custom";

const PRESET_TARGETS = ["eyes", "eyebrows", "mouth"] as const;

export type StudioSelections = Record<string, string>;

/** Saved settings: one option id per field, stored in User.avatarConfig. */
export interface StudioConfig extends StudioSelections {
	kind: "studio";
	version: string;
}

const FIELD_BY_ID = new Map(FIELDS.map((f) => [f.id, f]));

function optionOf(fieldId: string, selections: StudioSelections) {
	const field = FIELD_BY_ID.get(fieldId);
	return (
		field?.options.find((o) => o.id === selections[fieldId]) ??
		field?.options.find((o) => o.id === DEFAULT_SELECTIONS[fieldId])
	);
}

/** Accepts any object; unknown fields are dropped and bad values defaulted. */
export const studioConfigSchema = z
	.object(
		Object.fromEntries(
			FIELDS.map((f) => [f.id, z.string().max(40).optional()]),
		),
	)
	.passthrough();

/** Fills in defaults and replaces anything not in the catalog. */
export function normalizeSelections(raw: unknown): StudioSelections {
	const input =
		raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
	const out: StudioSelections = {};
	for (const field of FIELDS) {
		const value = input[field.id];
		const valid =
			typeof value === "string" &&
			(field.options.some((o) => o.id === value) ||
				(field.kind === "preset" && value === CUSTOM_EXPRESSION));
		out[field.id] = valid ? value : DEFAULT_SELECTIONS[field.id];
	}
	return out;
}

export function toStoredConfig(selections: StudioSelections): StudioConfig {
	return {
		kind: "studio",
		version: String(STUDIO_VERSION),
		...normalizeSelections(selections),
	};
}

/** The preset whose eyes/brows/mouth match, or "custom". */
function matchingExpression(selections: StudioSelections): string {
	const field = FIELD_BY_ID.get("expression");
	const hit = field?.options.find((o) =>
		PRESET_TARGETS.every((t) => o.sets?.[t] === selections[t]),
	);
	return hit?.id ?? CUSTOM_EXPRESSION;
}

/**
 * Selects one option. Expression presets set eyes, eyebrows and mouth;
 * changing one of those afterwards updates `expression` to match.
 */
export function applySelection(
	selections: StudioSelections,
	fieldId: string,
	optionId: string,
): StudioSelections {
	const field = FIELD_BY_ID.get(fieldId);
	const option = field?.options.find((o) => o.id === optionId);
	if (!field || !option) {
		return selections;
	}
	const next = { ...selections, [fieldId]: optionId };
	if (field.kind === "preset") {
		Object.assign(next, option.sets ?? {});
	} else if ((PRESET_TARGETS as readonly string[]).includes(fieldId)) {
		next.expression = matchingExpression(next);
	}
	return next;
}

/** Hex colours for every placeholder, from the selected colour options. */
export function paletteFor(
	selections: StudioSelections,
): Record<string, string> {
	const colors: Record<string, string> = {};
	for (const field of FIELDS) {
		if (field.kind === "color") {
			Object.assign(colors, optionOf(field.id, selections)?.colors ?? {});
		}
	}
	return colors;
}

export interface ComposeOptions {
	/** Crop, e.g. a field's `focus` for zoomed thumbnails. */
	viewBox?: string;
	/** width/height attributes (default 256). */
	size?: number;
}

/** The full avatar as an SVG document. */
export function composeAvatarSvg(
	raw: StudioSelections,
	options: ComposeOptions = {},
): string {
	const selections = normalizeSelections(raw);
	const colors = paletteFor(selections);
	const pose = optionOf("pose", selections);
	let body = "";
	for (const layer of LAYERS) {
		let fragment = "";
		for (const field of FIELDS) {
			if (field.kind !== "shape") {
				continue;
			}
			fragment +=
				optionOf(field.id, selections)?.layers?.[layer.id] ?? "";
		}
		if (!fragment) {
			continue;
		}
		body +=
			layer.head && pose?.headTransform
				? `<g transform="${pose.headTransform}">${fragment}</g>`
				: fragment;
	}
	body = body.replace(
		/\{(\w+)\}/g,
		(_, name: string) => colors[name] ?? "#000",
	);
	const size = options.size ?? CANVAS;
	const viewBox = options.viewBox ?? `0 0 ${CANVAS} ${CANVAS}`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${size}" height="${size}">${body}</svg>`;
}

/** Weighted random pick — keeps randomized avatars looking intentional. */
function pick<T>(items: T[], random: () => number): T {
	return items[Math.floor(random() * items.length) % items.length];
}

const MOSTLY_NONE: Record<string, number> = {
	facialHair: 0.65,
	glasses: 0.55,
	headwear: 0.6,
	earrings: 0.6,
	neckwear: 0.7,
};

export function randomSelections(
	random: () => number = Math.random,
): StudioSelections {
	let out: StudioSelections = {};
	for (const field of FIELDS) {
		if (field.kind === "preset") {
			continue;
		}
		let options = field.options;
		const noneChance = MOSTLY_NONE[field.id];
		if (noneChance !== undefined) {
			if (random() < noneChance) {
				out[field.id] = "none";
				continue;
			}
			options = options.filter((o) => o.id !== "none");
		}
		if (field.id === "base") {
			out.base = random() < 0.25 ? "monkey" : "human";
			continue;
		}
		if (field.id === "skin") {
			// Fantasy tones now and then.
			options =
				random() < 0.1
					? options
					: options.filter((o) => !["mint", "lilac"].includes(o.id));
		}
		if (field.id === "pose") {
			options = random() < 0.6 ? options.slice(0, 1) : options;
		}
		out[field.id] = pick(options, random).id;
	}
	const expressions = FIELD_BY_ID.get("expression")?.options ?? [];
	out = applySelection(out, "expression", pick(expressions, random).id);
	if (out.bgColor2 === out.bgColor) {
		const colors = FIELD_BY_ID.get("bgColor2")?.options ?? [];
		out.bgColor2 = pick(
			colors.filter((o) => o.id !== out.bgColor),
			random,
		).id;
	}
	return normalizeSelections(out);
}

export function defaultSelections(): StudioSelections {
	return { ...DEFAULT_SELECTIONS };
}

/** What the apps download: everything needed to edit and preview locally. */
export function studioCatalog() {
	return {
		version: STUDIO_VERSION,
		canvas: CANVAS,
		customExpression: CUSTOM_EXPRESSION,
		layers: LAYERS,
		groups: GROUPS.map((g) => ({ ...g })),
		fields: FIELDS as StudioField[],
		defaults: defaultSelections(),
	};
}

export type { StudioField, StudioOption };
