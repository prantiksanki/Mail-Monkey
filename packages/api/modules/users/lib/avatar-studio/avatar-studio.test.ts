import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { readAvatarSettings, writeAvatarSettings } from "../avatar-settings";
import {
	applyStudioAiChoice,
	STUDIO_AI_SYSTEM_PROMPT,
	type StudioAiChoice,
} from "./ai";
import { FIELDS, GROUPS, LAYERS } from "./catalog";
import {
	applySelection,
	CUSTOM_EXPRESSION,
	composeAvatarSvg,
	defaultSelections,
	normalizeSelections,
	paletteFor,
	randomSelections,
	studioCatalog,
} from "./compose";
import { renderStudioPng, STUDIO_PNG_SIZE } from "./render";

/** Small deterministic RNG for repeatable "random" avatars. */
function seeded(seed: number) {
	let s = seed;
	return () => {
		s = (s * 9301 + 49297) % 233280;
		return s / 233280;
	};
}

async function isValidSvg(svg: string) {
	const meta = await sharp(Buffer.from(svg)).metadata();
	return meta.format === "svg" && (meta.width ?? 0) > 0;
}

describe("Avatar Studio catalog", () => {
	it("covers every requested category", () => {
		const ids = FIELDS.map((f) => f.id);
		for (const id of [
			"base",
			"faceShape",
			"skin",
			"eyes",
			"eyeColor",
			"eyebrows",
			"nose",
			"mouth",
			"expression",
			"pose",
			"hair",
			"hairColor",
			"facialHair",
			"clothing",
			"clothingColor",
			"glasses",
			"headwear",
			"earrings",
			"background",
		]) {
			expect(ids).toContain(id);
		}
		for (const field of FIELDS) {
			expect(GROUPS.map((g) => g.id)).toContain(field.group);
			expect(new Set(field.options.map((o) => o.id)).size).toBe(
				field.options.length,
			);
		}
	});

	it("only draws on known layers with known colour placeholders", () => {
		const layerIds = new Set(LAYERS.map((l) => l.id));
		const colors = new Set<string>();
		for (const f of FIELDS.filter((f) => f.kind === "color")) {
			for (const o of f.options) {
				for (const k of Object.keys(o.colors ?? {})) {
					colors.add(k);
				}
			}
		}
		for (const field of FIELDS) {
			for (const option of field.options) {
				for (const [layer, svg] of Object.entries(
					option.layers ?? {},
				)) {
					expect(
						layerIds.has(layer),
						`${field.id}.${option.id} → ${layer}`,
					).toBe(true);
					for (const [, name] of svg.matchAll(/\{(\w+)\}/g)) {
						expect(
							colors.has(name),
							`${field.id}.${option.id} uses {${name}}`,
						).toBe(true);
					}
				}
			}
		}
	});

	it("renders every option of every category as valid SVG", async () => {
		for (const field of FIELDS) {
			for (const option of field.options) {
				const svg = composeAvatarSvg(
					applySelection(defaultSelections(), field.id, option.id),
					{ viewBox: field.focus },
				);
				expect(await isValidSvg(svg), `${field.id}.${option.id}`).toBe(
					true,
				);
			}
		}
	});

	it("combines elements from every category in one avatar", async () => {
		let s = defaultSelections();
		for (const [field, value] of Object.entries({
			base: "monkey",
			hair: "curly",
			hairColor: "black",
			glasses: "round",
			headwear: "headphones",
			clothing: "hoodie",
			clothingColor: "blue",
			facialHair: "goatee",
			earrings: "hoops",
			neckwear: "scarf",
			background: "skyline",
			pose: "wave",
			expression: "friendly",
		})) {
			s = applySelection(s, field, value);
		}
		const svg = composeAvatarSvg(s);
		const palette = paletteFor(s);
		const fill = (fragment: string) =>
			fragment.replace(
				/\{(\w+)\}/g,
				(_, n: string) => palette[n] ?? "#000",
			);
		// Every chosen part is drawn, and in layer order (back to front).
		let last = -1;
		for (const layer of ["hair", "glasses", "headwear", "hand"]) {
			const field = FIELDS.find((f) =>
				f.options.some((o) => o.id === s[f.id] && o.layers?.[layer]),
			);
			const fragment = field?.options.find((o) => o.id === s[field.id])
				?.layers?.[layer];
			expect(fragment, layer).toBeTruthy();
			const at = svg.indexOf(fill(fragment ?? ""));
			expect(at, layer).toBeGreaterThan(last);
			last = at;
		}
		expect(svg).toContain("rotate(12 216 150)"); // waving hand
		expect(svg).not.toMatch(/\{\w+\}/); // every placeholder filled
		expect(await isValidSvg(svg)).toBe(true);
	});

	it("applies poses to the head only", () => {
		const svg = composeAvatarSvg({
			...defaultSelections(),
			pose: "tiltLeft",
		});
		expect(svg).toContain('<g transform="rotate(-7 128 170)">');
		const background = svg.slice(0, svg.indexOf("<g transform"));
		expect(background).toContain("<rect"); // background drawn untransformed first
	});
});

describe("selections", () => {
	it("normalizes unknown fields and values to defaults", () => {
		const s = normalizeSelections({
			hair: "afro",
			eyes: "laser",
			evil: "<script>",
		});
		expect(s.hair).toBe("afro");
		expect(s.eyes).toBe(defaultSelections().eyes);
		expect(s).not.toHaveProperty("evil");
		expect(normalizeSelections(null)).toEqual(defaultSelections());
	});

	it("expression presets set eyes, brows and mouth; tweaks become custom", () => {
		let s = applySelection(defaultSelections(), "expression", "surprised");
		expect(s).toMatchObject({
			expression: "surprised",
			eyes: "wide",
			eyebrows: "raised",
			mouth: "surprised",
		});
		s = applySelection(s, "mouth", "smile");
		expect(s.expression).toBe(CUSTOM_EXPRESSION);
		s = applySelection(s, "eyes", "round");
		s = applySelection(s, "eyebrows", "natural");
		expect(s.expression).toBe("smiling"); // matches a preset again
		expect(normalizeSelections(s).expression).toBe("smiling");
		expect(
			normalizeSelections({ expression: CUSTOM_EXPRESSION }).expression,
		).toBe(CUSTOM_EXPRESSION);
	});

	it("ignores unknown options", () => {
		const s = defaultSelections();
		expect(applySelection(s, "hair", "nope")).toBe(s);
		expect(applySelection(s, "nope", "x")).toBe(s);
	});

	it("randomizes into valid, varied avatars", () => {
		const seen = new Set<string>();
		const rng = seeded(42);
		for (let i = 0; i < 40; i++) {
			const s = randomSelections(rng);
			expect(normalizeSelections(s)).toEqual(s);
			expect(s.bgColor).not.toBe(s.bgColor2);
			seen.add(s.hair);
		}
		expect(seen.size).toBeGreaterThan(6);
	});
});

describe("saved PNG", () => {
	it("is small, square and optimized", async () => {
		const png = await renderStudioPng(randomSelections(seeded(7)));
		const meta = await sharp(png).metadata();
		expect(meta).toMatchObject({
			format: "png",
			width: STUDIO_PNG_SIZE,
			height: STUDIO_PNG_SIZE,
		});
		expect(png.length).toBeLessThan(80_000);
	});
});

describe("stored settings", () => {
	const classic = {
		style: "lorelei" as const,
		seed: "abc",
		backgroundColor: "b6e3f4",
		radius: 50,
		flip: false,
	};

	it("reads legacy classic-only rows", () => {
		expect(readAvatarSettings(classic)).toMatchObject({
			active: "classic",
			studio: null,
		});
		expect(readAvatarSettings(null)).toEqual({
			active: null,
			classic: null,
			studio: null,
		});
	});

	it("keeps both editors' settings when switching", () => {
		const studio = { ...defaultSelections(), hair: "bun" };
		const afterStudio = writeAvatarSettings(classic, {
			active: "studio",
			studio,
		});
		expect(afterStudio.active).toBe("studio");
		expect(afterStudio.studio?.hair).toBe("bun");
		expect(afterStudio.classic?.seed).toBe("abc");
		const afterClassic = writeAvatarSettings(afterStudio, {
			active: "classic",
			classic: { ...classic, seed: "new" },
		});
		expect(afterClassic.studio?.hair).toBe("bun");
		expect(afterClassic.classic?.seed).toBe("new");
		expect(readAvatarSettings(afterClassic)).toEqual(afterClassic);
	});
});

describe("AI description", () => {
	it("prompt lists the real options", () => {
		expect(STUDIO_AI_SYSTEM_PROMPT).toContain("curly = Curly");
		expect(STUDIO_AI_SYSTEM_PROMPT).toContain("hoodie = Hoodie");
	});

	it("applies valid choices, by id or label, and reports the rest", () => {
		const choice: Record<string, unknown> = {
			hair: "Curly",
			hairColor: "black",
			glasses: "round",
			clothing: "hoodie",
			clothingColor: "blue",
			expression: "friendly",
			mouth: "grin",
			headwear: "top hat",
			unsupported: ["freckles", "freckles"],
		};
		const { selections, changed, unsupported } = applyStudioAiChoice(
			defaultSelections(),
			choice as StudioAiChoice,
		);
		expect(selections).toMatchObject({
			hair: "curly",
			hairColor: "black",
			glasses: "round",
			clothing: "hoodie",
			eyes: "almond", // from "friendly"
			mouth: "grin", // explicit choice wins over the preset
			headwear: "none", // unknown → left unchanged
		});
		expect(selections.expression).toBe(CUSTOM_EXPRESSION);
		expect(changed).toContain("Hairstyle");
		expect(unsupported).toEqual(["freckles", "Hats & headphones: top hat"]);
	});
});

/**
 * The Flutter app assembles avatars itself from the downloaded catalog. This
 * fixture pins the expected SVG for several avatars; the Dart test renders
 * the same inputs and must match byte for byte. After changing the art, run
 *   UPDATE_AVATAR_FIXTURE=1 pnpm vitest run modules/users/lib/avatar-studio
 */
describe("cross-platform fixture", () => {
	const fixturePath = join(
		__dirname,
		"../../../../../../apps/mobile/test/fixtures/avatar_studio_fixture.json",
	);

	function buildFixture() {
		const rng = seeded(2024);
		const inputs = [
			defaultSelections(),
			{ ...defaultSelections(), pose: "tiltRight", hair: "afro" },
			...Array.from({ length: 6 }, () => randomSelections(rng)),
		];
		const focus = FIELDS.find((f) => f.id === "eyes")?.focus;
		return {
			catalog: studioCatalog(),
			cases: [
				...inputs.map((selections) => ({
					selections,
					svg: composeAvatarSvg(selections),
				})),
				{
					selections: inputs[2],
					viewBox: focus,
					size: 96,
					svg: composeAvatarSvg(inputs[2], {
						viewBox: focus,
						size: 96,
					}),
				},
			],
			presets: [
				{
					from: defaultSelections(),
					field: "expression",
					option: "excited",
					result: applySelection(
						defaultSelections(),
						"expression",
						"excited",
					),
				},
				{
					from: applySelection(
						defaultSelections(),
						"expression",
						"excited",
					),
					field: "mouth",
					option: "smile",
					result: applySelection(
						applySelection(
							defaultSelections(),
							"expression",
							"excited",
						),
						"mouth",
						"smile",
					),
				},
			],
		};
	}

	it("matches the fixture the Dart test uses", () => {
		const fixture = buildFixture();
		if (process.env.UPDATE_AVATAR_FIXTURE) {
			writeFileSync(
				fixturePath,
				`${JSON.stringify(fixture, null, "	")}
`,
			);
		}
		// Compared as data so the file can be formatted by Biome.
		expect(JSON.parse(readFileSync(fixturePath, "utf8"))).toEqual(
			JSON.parse(JSON.stringify(fixture)),
		);
	});
});
