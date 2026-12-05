import { z } from "zod";
import { FIELDS } from "./catalog";
import { applySelection, type StudioSelections } from "./compose";

/**
 * "Describe it to AI" for Avatar Studio: Sarvam turns a description into
 * catalog selections. Only ids that exist are applied; everything the model
 * couldn't map — or asked for that we can't draw — is reported back, so the
 * app never claims a feature it didn't add.
 */

const AI_FIELDS = FIELDS.filter((f) => f.id !== "pose");

export const studioAiSchema = z.object({
	...Object.fromEntries(
		AI_FIELDS.map((f) => [f.id, z.string().max(40).nullish()]),
	),
	unsupported: z.array(z.string().max(80)).max(10).nullish(),
});

export type StudioAiChoice = z.infer<typeof studioAiSchema>;

export const STUDIO_AI_SYSTEM_PROMPT = `You design cartoon profile avatars for an email app by choosing options from a fixed catalog.
Return JSON with any of these keys, each set to ONE option id from its list. Only include keys the description mentions or clearly implies; leave the rest out.
${AI_FIELDS.map(
	(f) =>
		`- ${f.id} (${f.label}): ${f.options.map((o) => `${o.id} = ${o.label}`).join("; ")}`,
).join("\n")}
"expression" sets eyes, eyebrows and mouth together; only set those separately if the description asks for something specific.
Also return "unsupported": a short list of requested features that no option above can show (e.g. "freckles", "a red bow"). Never invent option ids.`;

/** Turns the model's answer into valid selections plus honest notes. */
export function applyStudioAiChoice(
	current: StudioSelections,
	choice: StudioAiChoice,
): { selections: StudioSelections; changed: string[]; unsupported: string[] } {
	let selections = { ...current };
	const changed: string[] = [];
	const unsupported = (choice.unsupported ?? [])
		.map((s) => s.trim())
		.filter(Boolean);
	const record = choice as Record<string, unknown>;
	// Expression first, so explicit eyes/mouth choices can refine it.
	const ordered = [
		...AI_FIELDS.filter((f) => f.id === "expression"),
		...AI_FIELDS.filter((f) => f.id !== "expression"),
	];
	for (const field of ordered) {
		const raw = record[field.id];
		if (typeof raw !== "string" || !raw.trim()) {
			continue;
		}
		const wanted = raw.trim().toLowerCase();
		const option = field.options.find(
			(o) =>
				o.id.toLowerCase() === wanted ||
				o.label.toLowerCase() === wanted,
		);
		if (!option) {
			unsupported.push(`${field.label}: ${raw.trim()}`);
			continue;
		}
		if (selections[field.id] !== option.id) {
			changed.push(field.label);
		}
		selections = applySelection(selections, field.id, option.id);
	}
	return { selections, changed, unsupported: [...new Set(unsupported)] };
}
