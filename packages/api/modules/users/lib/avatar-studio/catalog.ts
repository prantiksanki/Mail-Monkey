/**
 * Avatar Studio art: an original, modular Mail Monkey character.
 *
 * Everything is drawn on one 256×256 canvas with fixed anchor points, so any
 * combination of options lines up:
 *
 *   head centre (128, 108) · face spans x≈78–178, y≈50–166
 *   ears x≈78 / 178, y 112 · eyes x 108 / 148, y 112 · brows y≈96
 *   nose (128, 128) · mouth (128, 148) · neck x 110–146 · shoulders y≥190
 *
 * Each option adds SVG fragments to named layers (LAYERS, bottom → top).
 * Colours are placeholders ({skin}, {hair}, {cloth}…) filled from the
 * palettes, so every shape works with every colour. Poses rotate the head
 * layers only. The Flutter app downloads this catalog and assembles it with
 * the same rules (see compose.ts and the shared fixture test).
 */

export const CANVAS = 256;

export interface Layer {
	id: string;
	/** Moves with the head when a pose tilts it. */
	head: boolean;
}

export const LAYERS: Layer[] = [
	{ id: "background", head: false },
	{ id: "hairBack", head: true },
	{ id: "body", head: false },
	{ id: "clothing", head: false },
	{ id: "neckwear", head: false },
	{ id: "ears", head: true },
	{ id: "faceBack", head: true },
	{ id: "face", head: true },
	{ id: "muzzle", head: true },
	{ id: "eyes", head: true },
	{ id: "eyebrows", head: true },
	{ id: "nose", head: true },
	{ id: "facialHair", head: true },
	{ id: "mouth", head: true },
	{ id: "hair", head: true },
	{ id: "earrings", head: true },
	{ id: "glasses", head: true },
	{ id: "headwear", head: true },
	{ id: "hand", head: false },
];

export interface StudioOption {
	id: string;
	label: string;
	/** SVG fragments by layer id. */
	layers?: Record<string, string>;
	/** Colour values this option provides (colour fields). */
	colors?: Record<string, string>;
	/** Preset: the selections it applies (expressions). */
	sets?: Record<string, string>;
	/** Pose: transform applied to the head layers. */
	headTransform?: string;
}

export interface StudioField {
	id: string;
	label: string;
	group: string;
	kind: "shape" | "color" | "preset";
	/** Zoomed viewBox for this field's option thumbnails. */
	focus?: string;
	options: StudioOption[];
}

export const GROUPS = [
	{ id: "face", label: "Face" },
	{ id: "expression", label: "Expression & pose" },
	{ id: "hair", label: "Hair" },
	{ id: "clothing", label: "Clothing" },
	{ id: "accessories", label: "Accessories" },
	{ id: "background", label: "Background" },
] as const;

const FACE_FOCUS = "64 40 128 128";
const EYES_FOCUS = "84 78 88 60";
const MOUTH_FOCUS = "92 112 72 64";
const BODY_FOCUS = "16 120 224 136";
const HEAD_FOCUS = "40 8 176 176";

const LIP = "#4a2626";
const INK = "#1d1b20";

// ── helpers ──────────────────────────────────────────────────────────────────

const both = (draw: (cx: number, side: 1 | -1) => string) =>
	draw(108, -1) + draw(148, 1);

/** Circles along an arc — curly hair, afro outlines. */
function curls(
	cx: number,
	cy: number,
	radius: number,
	from: number,
	to: number,
	count: number,
	size: number,
): string {
	let out = "";
	for (let i = 0; i < count; i++) {
		const a = ((from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
		const x = (cx + radius * Math.cos(a)).toFixed(1);
		const y = (cy + radius * Math.sin(a)).toFixed(1);
		out += `<circle cx="${x}" cy="${y}" r="${size}" fill="{hair}"/>`;
	}
	return out;
}

// ── base character ───────────────────────────────────────────────────────────

const HUMAN_EARS = `<ellipse cx="80" cy="114" rx="10" ry="14" fill="{skin}"/><ellipse cx="176" cy="114" rx="10" ry="14" fill="{skin}"/><ellipse cx="80" cy="115" rx="5" ry="8" fill="{skinShade}"/><ellipse cx="176" cy="115" rx="5" ry="8" fill="{skinShade}"/>`;

const MONKEY_EARS = `<circle cx="72" cy="108" r="22" fill="{hair}"/><circle cx="184" cy="108" r="22" fill="{hair}"/><circle cx="72" cy="108" r="13" fill="{skinShade}"/><circle cx="184" cy="108" r="13" fill="{skinShade}"/>`;

/** Neck, drawn under every outfit. */
const BODY = `<rect x="110" y="146" width="36" height="64" rx="12" fill="{skinShade}"/>`;

const BASES: StudioOption[] = [
	{ id: "human", label: "Person", layers: { body: BODY, ears: HUMAN_EARS } },
	{
		id: "monkey",
		label: "Mail Monkey",
		layers: {
			body: BODY,
			ears: MONKEY_EARS,
			// Fur around the face, in the hair colour.
			faceBack: `<ellipse cx="128" cy="104" rx="60" ry="64" fill="{hair}"/>`,
			muzzle: `<ellipse cx="128" cy="140" rx="34" ry="25" fill="{skinLight}"/>`,
		},
	},
];

const FACE_SHAPES: StudioOption[] = [
	{
		id: "round",
		label: "Round",
		layers: {
			face: `<ellipse cx="128" cy="110" rx="50" ry="56" fill="{skin}"/>`,
		},
	},
	{
		id: "oval",
		label: "Oval",
		layers: {
			face: `<ellipse cx="128" cy="108" rx="46" ry="60" fill="{skin}"/>`,
		},
	},
	{
		id: "square",
		label: "Square",
		layers: {
			face: `<rect x="78" y="54" width="100" height="110" rx="32" fill="{skin}"/>`,
		},
	},
	{
		id: "heart",
		label: "Heart",
		layers: {
			face: `<path d="M128 168C98 162 78 138 78 104C78 72 100 52 128 52C156 52 178 72 178 104C178 138 158 162 128 168Z" fill="{skin}"/>`,
		},
	},
	{
		id: "long",
		label: "Long",
		layers: {
			face: `<ellipse cx="128" cy="110" rx="44" ry="62" fill="{skin}"/>`,
		},
	},
];

const SKINS: StudioOption[] = [
	["porcelain", "Porcelain", "#F9D7C3", "#E8B79E", "#FCEADF"],
	["fair", "Fair", "#F3CFA5", "#DDAE7E", "#F8E1C6"],
	["light", "Light", "#E8B98A", "#CC9563", "#F2D1AE"],
	["medium", "Medium", "#D19A66", "#B0784A", "#E2B88E"],
	["tan", "Tan", "#B77B4B", "#956036", "#CF9C70"],
	["brown", "Brown", "#95603A", "#764729", "#B5825C"],
	["dark", "Dark", "#73472A", "#58341D", "#94684A"],
	["deep", "Deep", "#4E301E", "#3A2216", "#6E4C36"],
	["mint", "Mint", "#A8E6CF", "#7FC8A9", "#CFF5E4"],
	["lilac", "Lilac", "#D7B9F2", "#B48FD6", "#ECDDFA"],
].map(([id, label, skin, skinShade, skinLight]) => ({
	id: id as string,
	label: label as string,
	colors: {
		skin: skin as string,
		skinShade: skinShade as string,
		skinLight: skinLight as string,
	},
}));

// ── eyes, brows, nose, mouth ─────────────────────────────────────────────────

const eyeOpen = (rx: number, ry: number, iris: number) =>
	both(
		(cx) =>
			`<ellipse cx="${cx}" cy="112" rx="${rx}" ry="${ry}" fill="#fff"/><circle cx="${cx}" cy="113" r="${iris}" fill="{eye}"/><circle cx="${cx}" cy="113" r="${(iris * 0.45).toFixed(1)}" fill="${INK}"/><circle cx="${cx + 2}" cy="110.5" r="1.6" fill="#fff"/>`,
	);

const EYES: StudioOption[] = [
	{ id: "round", label: "Round", layers: { eyes: eyeOpen(9, 8.5, 5) } },
	{ id: "wide", label: "Wide", layers: { eyes: eyeOpen(11, 11, 6.5) } },
	{
		id: "almond",
		label: "Almond",
		layers: {
			eyes: both(
				(cx) =>
					`<path d="M${cx - 11} 112Q${cx} 103 ${cx + 11} 112Q${cx} 119 ${cx - 11} 112Z" fill="#fff"/><circle cx="${cx}" cy="112" r="4.6" fill="{eye}"/><circle cx="${cx}" cy="112" r="2" fill="${INK}"/><circle cx="${cx + 1.5}" cy="110.5" r="1.2" fill="#fff"/>`,
			),
		},
	},
	{
		id: "happy",
		label: "Happy",
		layers: {
			eyes: both(
				(cx) =>
					`<path d="M${cx - 9} 115Q${cx} 104 ${cx + 9} 115" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
			),
		},
	},
	{
		id: "sleepy",
		label: "Sleepy",
		layers: {
			eyes: both(
				(cx) =>
					`<ellipse cx="${cx}" cy="113" rx="9" ry="7" fill="#fff"/><circle cx="${cx}" cy="115" r="4.5" fill="{eye}"/><circle cx="${cx}" cy="115" r="2" fill="${INK}"/><path d="M${cx - 10} 113Q${cx} 102 ${cx + 10} 113Z" fill="{skinShade}"/><path d="M${cx - 10} 113L${cx + 10} 113" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
			),
		},
	},
	{
		id: "wink",
		label: "Wink",
		layers: {
			eyes:
				`<ellipse cx="108" cy="112" rx="9" ry="8.5" fill="#fff"/><circle cx="108" cy="113" r="5" fill="{eye}"/><circle cx="108" cy="113" r="2.2" fill="${INK}"/><circle cx="110" cy="110.5" r="1.6" fill="#fff"/>` +
				`<path d="M139 113Q148 119 157 113" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "closed",
		label: "Calm",
		layers: {
			eyes: both(
				(cx) =>
					`<path d="M${cx - 9} 111Q${cx} 119 ${cx + 9} 111" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
			),
		},
	},
];

const EYE_COLORS: StudioOption[] = [
	["brown", "Brown", "#6B3E1F"],
	["dark", "Dark brown", "#2E1C12"],
	["hazel", "Hazel", "#8E7618"],
	["amber", "Amber", "#C98A1B"],
	["green", "Green", "#2E8B57"],
	["blue", "Blue", "#3B82F6"],
	["grey", "Grey", "#6B7A89"],
].map(([id, label, eye]) => ({
	id: id as string,
	label: label as string,
	colors: { eye: eye as string },
}));

const brow = (width: number, left: string, right: string) =>
	`<path d="${left}" stroke="{hairShade}" stroke-width="${width}" fill="none" stroke-linecap="round"/><path d="${right}" stroke="{hairShade}" stroke-width="${width}" fill="none" stroke-linecap="round"/>`;

const BROW_NATURAL = ["M97 97Q107 91 118 95", "M138 95Q149 91 159 97"];

const EYEBROWS: StudioOption[] = [
	{
		id: "natural",
		label: "Natural",
		layers: { eyebrows: brow(4, BROW_NATURAL[0], BROW_NATURAL[1]) },
	},
	{
		id: "thick",
		label: "Thick",
		layers: { eyebrows: brow(6.5, BROW_NATURAL[0], BROW_NATURAL[1]) },
	},
	{
		id: "thin",
		label: "Thin",
		layers: { eyebrows: brow(2.5, BROW_NATURAL[0], BROW_NATURAL[1]) },
	},
	{
		id: "raised",
		label: "Raised",
		layers: {
			eyebrows: brow(4, "M97 92Q107 83 118 89", "M138 89Q149 83 159 92"),
		},
	},
	{
		id: "serious",
		label: "Serious",
		layers: { eyebrows: brow(4.5, "M97 93L118 99", "M138 99L159 93") },
	},
	{
		id: "worried",
		label: "Worried",
		layers: { eyebrows: brow(4, "M97 98L118 92", "M138 92L159 98") },
	},
	{ id: "none", label: "None" },
];

const NOSES: StudioOption[] = [
	{
		id: "button",
		label: "Button",
		layers: {
			nose: `<ellipse cx="128" cy="130" rx="5.5" ry="4.5" fill="{skinShade}"/>`,
		},
	},
	{
		id: "curved",
		label: "Curved",
		layers: {
			nose: `<path d="M121 131Q128 138 135 131" stroke="{skinShade}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "pointed",
		label: "Pointed",
		layers: {
			nose: `<path d="M129 116L122 133L132 133" stroke="{skinShade}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
		},
	},
	{
		id: "wide",
		label: "Wide",
		layers: {
			nose: `<ellipse cx="128" cy="130" rx="10" ry="6" fill="{skinShade}"/><circle cx="123" cy="131" r="1.8" fill="${LIP}" opacity=".45"/><circle cx="133" cy="131" r="1.8" fill="${LIP}" opacity=".45"/>`,
		},
	},
	{
		id: "line",
		label: "Simple",
		layers: {
			nose: `<path d="M128 119L128 132" stroke="{skinShade}" stroke-width="3" stroke-linecap="round"/>`,
		},
	},
];

const MOUTHS: StudioOption[] = [
	{
		id: "smile",
		label: "Smile",
		layers: {
			mouth: `<path d="M114 146Q128 160 142 146" stroke="${LIP}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "grin",
		label: "Grin",
		layers: {
			mouth: `<path d="M112 144Q128 166 144 144Z" fill="${LIP}"/><path d="M114 145L142 145Q140 151 128 152Q116 151 114 145Z" fill="#fff"/>`,
		},
	},
	{
		id: "laugh",
		label: "Laugh",
		layers: {
			mouth: `<path d="M110 142Q128 176 146 142Z" fill="${LIP}"/><ellipse cx="128" cy="158" rx="10" ry="5.5" fill="#E57373"/><path d="M113 143L143 143Q141 148 128 149Q115 148 113 143Z" fill="#fff"/>`,
		},
	},
	{
		id: "neutral",
		label: "Neutral",
		layers: {
			mouth: `<path d="M117 150L139 150" stroke="${LIP}" stroke-width="3.5" stroke-linecap="round"/>`,
		},
	},
	{
		id: "smirk",
		label: "Smirk",
		layers: {
			mouth: `<path d="M115 151Q130 155 142 144" stroke="${LIP}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "surprised",
		label: "Surprised",
		layers: {
			mouth: `<ellipse cx="128" cy="152" rx="6.5" ry="8.5" fill="${LIP}"/>`,
		},
	},
	{
		id: "tongue",
		label: "Playful",
		layers: {
			mouth: `<path d="M114 146Q128 158 142 146" stroke="${LIP}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M122 151Q128 166 134 151Z" fill="#E57373"/>`,
		},
	},
];

const EXPRESSIONS: StudioOption[] = [
	["smiling", "Smiling", "round", "natural", "smile"],
	["happy", "Happy", "happy", "natural", "laugh"],
	["friendly", "Friendly", "almond", "natural", "smile"],
	["excited", "Excited", "wide", "raised", "grin"],
	["serious", "Serious", "round", "serious", "neutral"],
	["surprised", "Surprised", "wide", "raised", "surprised"],
	["playful", "Playful", "wink", "natural", "tongue"],
	["calm", "Calm", "closed", "natural", "smirk"],
].map(([id, label, eyes, eyebrows, mouth]) => ({
	id: id as string,
	label: label as string,
	sets: {
		eyes: eyes as string,
		eyebrows: eyebrows as string,
		mouth: mouth as string,
	},
}));

const POSES: StudioOption[] = [
	{ id: "straight", label: "Straight" },
	{
		id: "tiltLeft",
		label: "Head tilt left",
		headTransform: "rotate(-7 128 170)",
	},
	{
		id: "tiltRight",
		label: "Head tilt right",
		headTransform: "rotate(7 128 170)",
	},
	{
		id: "wave",
		label: "Wave",
		layers: {
			hand: `<path d="M196 256L212 178" stroke="{cloth}" stroke-width="24" stroke-linecap="round"/><g transform="rotate(12 216 150)"><rect x="203" y="134" width="26" height="30" rx="12" fill="{skin}"/><rect x="204" y="118" width="6" height="22" rx="3" fill="{skin}"/><rect x="211" y="114" width="6" height="24" rx="3" fill="{skin}"/><rect x="218" y="116" width="6" height="22" rx="3" fill="{skin}"/><rect x="224" y="122" width="5.5" height="18" rx="2.75" fill="{skin}"/><rect x="194" y="142" width="14" height="6" rx="3" transform="rotate(-35 200 145)" fill="{skin}"/></g>`,
		},
	},
	{
		id: "thumbsUp",
		label: "Thumbs up",
		layers: {
			hand: `<path d="M200 256L210 196" stroke="{cloth}" stroke-width="24" stroke-linecap="round"/><rect x="196" y="164" width="30" height="28" rx="10" fill="{skin}"/><rect x="203" y="142" width="9" height="28" rx="4.5" fill="{skin}"/><path d="M200 172L222 172M200 180L222 180" stroke="{skinShade}" stroke-width="2" stroke-linecap="round"/>`,
		},
	},
];

// ── hair ─────────────────────────────────────────────────────────────────────

const SHORT_CAP = `<path d="M76 106C70 60 98 40 128 40C160 40 186 60 180 106C176 90 168 81 160 76C140 84 112 84 94 76C86 82 80 92 76 106Z" fill="{hair}"/>`;

const HAIR: StudioOption[] = [
	{ id: "none", label: "Bald" },
	{
		id: "buzz",
		label: "Buzz cut",
		layers: {
			hair: `<path d="M80 100C78 62 100 49 128 49C156 49 178 62 176 100C168 82 150 73 128 73C106 73 88 82 80 100Z" fill="{hair}" opacity=".9"/>`,
		},
	},
	{ id: "short", label: "Short", layers: { hair: SHORT_CAP } },
	{
		id: "sidePart",
		label: "Side part",
		layers: {
			hair: `<path d="M76 108C70 58 100 38 132 40C166 42 186 64 180 108C176 90 170 80 164 74C140 72 118 64 104 56C100 72 90 86 76 108Z" fill="{hair}"/><path d="M104 56C112 50 124 46 134 46" stroke="{hairShade}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "quiff",
		label: "Quiff",
		layers: {
			hair: `${SHORT_CAP}<path d="M92 66C96 28 152 18 172 48C150 40 128 44 116 66Z" fill="{hair}"/><path d="M110 50C126 36 150 34 164 44" stroke="{hairShade}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "spiky",
		label: "Spiky",
		layers: {
			hair: `<path d="M76 104C72 78 78 62 86 54L84 34L102 46L108 24L122 42L132 20L142 42L156 26L160 48L176 36L172 58C180 68 182 84 180 104C174 88 164 78 152 74C134 82 114 82 100 74C90 80 80 90 76 104Z" fill="{hair}"/>`,
		},
	},
	{
		id: "curly",
		label: "Curly",
		layers: {
			hair: `<path d="M78 100C74 62 100 44 128 44C156 44 182 62 178 100C168 84 150 76 128 76C106 76 88 84 78 100Z" fill="{hair}"/>${curls(128, 100, 52, 195, 345, 11, 11)}`,
		},
	},
	{
		id: "afro",
		label: "Afro",
		layers: {
			hairBack: `<circle cx="128" cy="92" r="72" fill="{hair}"/>${curls(128, 92, 70, 160, 380, 16, 13)}`,
			hair: `<path d="M80 98C78 70 100 56 128 56C156 56 178 70 176 98C166 84 150 78 128 78C106 78 90 84 80 98Z" fill="{hair}"/>`,
		},
	},
	{
		id: "bob",
		label: "Bob",
		layers: {
			hairBack: `<path d="M70 110C62 50 100 32 128 32C156 32 194 50 186 110L188 158C178 166 168 162 164 152L92 152C88 162 78 166 68 158Z" fill="{hair}"/>`,
			hair: `<path d="M78 102C74 56 104 40 128 40C152 40 182 56 178 102C170 84 156 72 128 72C100 72 86 84 78 102Z" fill="{hair}"/>`,
		},
	},
	{
		id: "longStraight",
		label: "Long straight",
		layers: {
			hairBack: `<path d="M70 110C62 48 100 30 128 30C156 30 194 48 186 110L190 216C176 224 160 220 156 208L100 208C96 220 80 224 66 216Z" fill="{hair}"/>`,
			hair: `<path d="M78 104C74 54 104 38 130 40C158 42 182 58 178 104C172 84 160 72 144 66C128 76 102 80 88 78C84 86 80 94 78 104Z" fill="{hair}"/>`,
		},
	},
	{
		id: "longWavy",
		label: "Long wavy",
		layers: {
			hairBack: `<path d="M70 108C62 48 100 30 128 30C156 30 194 48 186 108C196 128 182 140 192 160C200 178 186 196 194 214C178 226 162 220 158 208L98 208C94 220 78 226 62 214C70 196 56 178 64 160C74 140 60 128 70 108Z" fill="{hair}"/>`,
			hair: `<path d="M78 104C74 54 104 38 128 38C152 38 182 54 178 104C170 82 152 70 128 70C118 82 98 88 86 86C82 92 80 98 78 104Z" fill="{hair}"/>`,
		},
	},
	{
		id: "ponytail",
		label: "Ponytail",
		layers: {
			hairBack: `<path d="M164 62C204 60 218 112 202 170C196 150 190 124 172 98Z" fill="{hair}"/><circle cx="170" cy="66" r="8" fill="{hairShade}"/>`,
			hair: `<path d="M78 102C74 56 102 40 128 40C156 40 182 56 178 102C170 84 156 74 128 72C100 74 86 84 78 102Z" fill="{hair}"/>`,
		},
	},
	{
		id: "bun",
		label: "Top bun",
		layers: {
			hairBack: `<circle cx="128" cy="36" r="22" fill="{hair}"/><path d="M110 50C118 46 138 46 146 50" stroke="{hairShade}" stroke-width="3" fill="none"/>`,
			hair: `<path d="M78 100C74 58 102 44 128 44C154 44 182 58 178 100C170 82 152 70 128 70C104 70 86 82 78 100Z" fill="{hair}"/>`,
		},
	},
];

const HAIR_COLORS: StudioOption[] = [
	["black", "Black", "#2B2B2E", "#141416"],
	["darkBrown", "Dark brown", "#4A3020", "#2E1D13"],
	["brown", "Brown", "#7B4B2A", "#55331C"],
	["auburn", "Auburn", "#8E3B26", "#662818"],
	["ginger", "Ginger", "#D9692E", "#A84E1F"],
	["blonde", "Blonde", "#E6C36A", "#B8963E"],
	["grey", "Grey", "#9AA0A6", "#6F757B"],
	["white", "White", "#ECEFF1", "#B5BCC2"],
	["blue", "Blue", "#3B82F6", "#1D4ED8"],
	["pink", "Pink", "#F472B6", "#DB2777"],
	["purple", "Purple", "#8B5CF6", "#6D28D9"],
	["green", "Green", "#22C55E", "#15803D"],
].map(([id, label, hair, hairShade]) => ({
	id: id as string,
	label: label as string,
	colors: { hair: hair as string, hairShade: hairShade as string },
}));

const FACIAL_HAIR: StudioOption[] = [
	{ id: "none", label: "None" },
	{
		id: "stubble",
		label: "Stubble",
		layers: {
			facialHair: `<path d="M84 128C86 160 106 172 128 172C150 172 170 160 172 128C164 146 150 156 128 156C106 156 92 146 84 128Z" fill="{hair}" opacity=".28"/><path d="M114 140Q128 134 142 140L142 144Q128 140 114 144Z" fill="{hair}" opacity=".28"/>`,
		},
	},
	{
		id: "moustache",
		label: "Moustache",
		layers: {
			facialHair: `<path d="M110 143C114 135 124 134 128 138C132 134 142 135 146 143C138 141 132 142 128 144C124 142 118 141 110 143Z" fill="{hair}"/>`,
		},
	},
	{
		id: "goatee",
		label: "Goatee",
		layers: {
			facialHair: `<path d="M116 160C118 174 138 174 140 160C136 164 120 164 116 160Z" fill="{hair}"/><path d="M114 141C118 136 124 136 128 139C132 136 138 136 142 141C136 140 132 141 128 143C124 141 120 140 114 141Z" fill="{hair}"/>`,
		},
	},
	{
		id: "shortBeard",
		label: "Short beard",
		layers: {
			facialHair: `<path d="M82 122C82 158 104 176 128 176C152 176 174 158 174 122C170 138 160 152 148 156C140 160 116 160 108 156C96 152 86 138 82 122Z" fill="{hair}"/><path d="M110 142C114 136 124 135 128 139C132 135 142 136 146 142C138 140 132 141 128 143C124 141 118 140 110 142Z" fill="{hair}"/>`,
		},
	},
	{
		id: "fullBeard",
		label: "Full beard",
		layers: {
			facialHair: `<path d="M80 116C78 166 104 188 128 188C152 188 178 166 176 116C172 134 164 144 156 146C148 160 108 160 100 146C92 144 84 134 80 116Z" fill="{hair}"/><path d="M110 142C114 135 124 134 128 138C132 134 142 135 146 142C138 140 132 141 128 143C124 141 118 140 110 142Z" fill="{hair}"/>`,
		},
	},
];

// ── clothing ─────────────────────────────────────────────────────────────────

const TORSO_CREW =
	"M34 256C34 214 70 194 106 190Q128 206 150 190C186 194 222 214 222 256Z";

const CLOTHING: StudioOption[] = [
	{
		id: "tshirt",
		label: "T-shirt",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{cloth}"/><path d="M106 190Q128 206 150 190" stroke="{clothShade}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
		},
	},
	{
		id: "vneck",
		label: "V-neck tee",
		layers: {
			clothing: `<path d="M108 188L128 226L148 188Z" fill="{skinShade}"/><path d="M34 256C34 214 70 194 108 190L128 224L148 190C186 194 222 214 222 256Z" fill="{cloth}"/><path d="M108 190L128 224L148 190" stroke="{clothShade}" stroke-width="4" fill="none" stroke-linejoin="round"/>`,
		},
	},
	{
		id: "shirt",
		label: "Collared shirt",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{cloth}"/><path d="M106 188L128 210L114 222L98 198Z" fill="{clothShade}"/><path d="M150 188L128 210L142 222L158 198Z" fill="{clothShade}"/><path d="M128 210L128 256" stroke="{clothShade}" stroke-width="2"/><circle cx="132" cy="222" r="2.4" fill="{clothAccent}"/><circle cx="132" cy="238" r="2.4" fill="{clothAccent}"/>`,
		},
	},
	{
		id: "hoodie",
		label: "Hoodie",
		layers: {
			clothing: `<path d="M92 198C92 172 164 172 164 198Q128 218 92 198Z" fill="{clothShade}"/><path d="${TORSO_CREW}" fill="{cloth}"/><path d="M98 194Q128 216 158 194" stroke="{clothShade}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M118 206L116 232M138 206L140 232" stroke="{clothAccent}" stroke-width="3" stroke-linecap="round"/><path d="M94 238L162 238L170 256L86 256Z" fill="{clothShade}"/>`,
		},
	},
	{
		id: "jacket",
		label: "Jacket",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{cloth}"/><path d="M108 190Q128 204 148 190L152 256L104 256Z" fill="#EEF1F5"/><path d="M108 190L100 256M148 190L156 256" stroke="{clothShade}" stroke-width="5"/><path d="M104 192L92 214L104 220M152 192L164 214L152 220" stroke="{clothShade}" stroke-width="4" fill="none" stroke-linejoin="round"/>`,
		},
	},
	{
		id: "suit",
		label: "Suit & tie",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{cloth}"/><path d="M108 188L128 240L148 188Z" fill="#F4F6F8"/><path d="M108 188L128 240L102 220L96 198Z" fill="{clothShade}"/><path d="M148 188L128 240L154 220L160 198Z" fill="{clothShade}"/><path d="M123 198L133 198L131 206L125 206Z" fill="{clothAccent}"/><path d="M125 206L131 206L136 236L128 246L120 236Z" fill="{clothAccent}"/>`,
		},
	},
	{
		id: "sweater",
		label: "Sweater",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{cloth}"/><path d="M106 190Q128 206 150 190" stroke="{clothShade}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M48 230L208 230" stroke="{clothAccent}" stroke-width="6" opacity=".85"/><path d="M42 242L214 242" stroke="{clothAccent}" stroke-width="6" opacity=".85"/>`,
		},
	},
	{
		id: "turtleneck",
		label: "Turtleneck",
		layers: {
			clothing: `<rect x="106" y="160" width="44" height="40" rx="12" fill="{clothShade}"/><path d="M34 256C34 214 70 194 110 192L146 192C186 194 222 214 222 256Z" fill="{cloth}"/><path d="M108 172L148 172M108 182L148 182" stroke="{cloth}" stroke-width="2" opacity=".6"/>`,
		},
	},
	{
		id: "overalls",
		label: "Overalls",
		layers: {
			clothing: `<path d="${TORSO_CREW}" fill="{clothAccent}"/><path d="M98 214L158 214L162 256L94 256Z" fill="{cloth}"/><path d="M84 200L100 216M172 200L156 216" stroke="{cloth}" stroke-width="9" stroke-linecap="round"/><circle cx="102" cy="220" r="3" fill="{clothShade}"/><circle cx="154" cy="220" r="3" fill="{clothShade}"/><rect x="116" y="226" width="24" height="16" rx="3" fill="{clothShade}" opacity=".6"/>`,
		},
	},
];

const CLOTHING_COLORS: StudioOption[] = [
	["navy", "Navy", "#1F3A5F", "#132840", "#F2C94C"],
	["charcoal", "Charcoal", "#2D2F35", "#1A1B1F", "#E05252"],
	["white", "White", "#F3F4F6", "#CDD2D8", "#2563EB"],
	["grey", "Grey", "#7A818C", "#575E68", "#F9FAFB"],
	["red", "Red", "#DC2626", "#991B1B", "#FDE68A"],
	["blue", "Blue", "#2563EB", "#1E40AF", "#FDE68A"],
	["sky", "Sky", "#38BDF8", "#0284C7", "#0F172A"],
	["teal", "Teal", "#0D9488", "#0F766E", "#FDE68A"],
	["green", "Green", "#16A34A", "#166534", "#FEF3C7"],
	["mustard", "Mustard", "#E0A526", "#A9761A", "#1F2937"],
	["purple", "Purple", "#7C3AED", "#5B21B6", "#F5D0FE"],
	["pink", "Pink", "#EC4899", "#BE185D", "#FDF2F8"],
	["olive", "Olive", "#6B7F3A", "#4D5C29", "#F5F5DC"],
	["brown", "Brown", "#8B5E3C", "#6B4429", "#F5E6D3"],
].map(([id, label, cloth, clothShade, clothAccent]) => ({
	id: id as string,
	label: label as string,
	colors: {
		cloth: cloth as string,
		clothShade: clothShade as string,
		clothAccent: clothAccent as string,
	},
}));

const NECKWEAR: StudioOption[] = [
	{ id: "none", label: "None" },
	{
		id: "necklace",
		label: "Necklace",
		layers: {
			neckwear: `<path d="M110 196Q128 222 146 196" stroke="{acc}" stroke-width="2.5" fill="none"/><circle cx="128" cy="215" r="4.5" fill="{acc}"/>`,
		},
	},
	{
		id: "bowtie",
		label: "Bow tie",
		layers: {
			neckwear: `<path d="M128 200L110 190L110 210Z" fill="{acc}"/><path d="M128 200L146 190L146 210Z" fill="{acc}"/><rect x="123" y="195" width="10" height="10" rx="3" fill="{accShade}"/>`,
		},
	},
	{
		id: "scarf",
		label: "Scarf",
		layers: {
			neckwear: `<path d="M98 186Q128 208 158 186L162 198Q128 222 94 198Z" fill="{acc}"/><path d="M140 204L150 246L136 248L130 208Z" fill="{accShade}"/>`,
		},
	},
];

// ── accessories ──────────────────────────────────────────────────────────────

const ARMS = `<path d="M95 108L80 104M161 108L176 104" stroke="{acc}" stroke-width="3" stroke-linecap="round"/>`;

const GLASSES: StudioOption[] = [
	{ id: "none", label: "None" },
	{
		id: "round",
		label: "Round glasses",
		layers: {
			glasses: `${both((cx) => `<circle cx="${cx}" cy="112" r="13" fill="#fff" fill-opacity=".14" stroke="{acc}" stroke-width="3"/>`)}<path d="M121 110Q128 105 135 110" stroke="{acc}" stroke-width="3" fill="none"/>${ARMS}`,
		},
	},
	{
		id: "square",
		label: "Square glasses",
		layers: {
			glasses: `${both((cx) => `<rect x="${cx - 14}" y="101" width="28" height="22" rx="5" fill="#fff" fill-opacity=".14" stroke="{acc}" stroke-width="3"/>`)}<path d="M122 110L134 110" stroke="{acc}" stroke-width="3"/>${ARMS}`,
		},
	},
	{
		id: "aviators",
		label: "Aviator sunglasses",
		layers: {
			glasses: `${both((cx, side) => `<path d="M${cx - 14 * -side} 103L${cx + 13 * -side} 103C${cx + 15 * -side} 116 ${cx + 6 * -side} 125 ${cx - 2 * -side} 125C${cx - 12 * -side} 125 ${cx - 15 * -side} 114 ${cx - 14 * -side} 103Z" fill="#1F2933" fill-opacity=".88" stroke="{acc}" stroke-width="2.5" stroke-linejoin="round"/>`)}<path d="M121 105L135 105" stroke="{acc}" stroke-width="2.5"/>${ARMS}`,
		},
	},
	{
		id: "wayfarers",
		label: "Wayfarer sunglasses",
		layers: {
			glasses: `${both((cx) => `<path d="M${cx - 15} 102L${cx + 15} 102L${cx + 12} 121L${cx - 12} 121Z" fill="#14171c" stroke="{acc}" stroke-width="3.5" stroke-linejoin="round"/>`)}<path d="M123 106L133 106" stroke="{acc}" stroke-width="3.5"/>${ARMS}`,
		},
	},
];

const HEADWEAR: StudioOption[] = [
	{ id: "none", label: "None" },
	{
		id: "cap",
		label: "Cap",
		layers: {
			headwear: `<path d="M76 82C76 36 180 36 180 82Z" fill="{acc}"/><path d="M118 76C150 66 198 70 208 82C184 88 148 86 118 84Z" fill="{accShade}"/><circle cx="128" cy="42" r="5" fill="{accShade}"/><path d="M128 42L128 80" stroke="{accShade}" stroke-width="2" opacity=".5"/>`,
		},
	},
	{
		id: "beanie",
		label: "Beanie",
		layers: {
			headwear: `<path d="M76 86C72 34 184 34 180 86Z" fill="{acc}"/><rect x="72" y="72" width="112" height="18" rx="9" fill="{accShade}"/><circle cx="128" cy="32" r="11" fill="{accShade}"/>`,
		},
	},
	{
		id: "fedora",
		label: "Fedora",
		layers: {
			headwear: `<ellipse cx="128" cy="72" rx="70" ry="11" fill="{acc}"/><path d="M90 70C90 30 166 30 166 70Z" fill="{acc}"/><path d="M118 36Q128 46 138 36" stroke="{accShade}" stroke-width="3" fill="none"/><rect x="90" y="58" width="76" height="10" fill="{accShade}"/>`,
		},
	},
	{
		id: "beret",
		label: "Beret",
		layers: {
			headwear: `<ellipse cx="120" cy="62" rx="58" ry="19" transform="rotate(-8 120 62)" fill="{acc}"/><rect x="120" y="36" width="5" height="8" rx="2" fill="{accShade}"/>`,
		},
	},
	{
		id: "headphones",
		label: "Headphones",
		layers: {
			headwear: `<path d="M72 112C66 28 190 28 184 112" stroke="{acc}" stroke-width="9" fill="none" stroke-linecap="round"/><rect x="60" y="96" width="20" height="34" rx="9" fill="{acc}"/><rect x="176" y="96" width="20" height="34" rx="9" fill="{acc}"/><rect x="66" y="102" width="8" height="22" rx="4" fill="{accShade}"/><rect x="182" y="102" width="8" height="22" rx="4" fill="{accShade}"/>`,
		},
	},
	{
		id: "headband",
		label: "Headband",
		layers: {
			headwear: `<path d="M78 78C100 64 156 64 178 78L178 90C156 76 100 76 78 90Z" fill="{acc}"/>`,
		},
	},
	{
		id: "crown",
		label: "Crown",
		layers: {
			headwear: `<path d="M92 62L94 30L111 46L128 22L145 46L162 30L164 62Z" fill="#F5C542" stroke="#C99A1E" stroke-width="2" stroke-linejoin="round"/><circle cx="128" cy="48" r="4" fill="{acc}"/>`,
		},
	},
];

const EARRINGS: StudioOption[] = [
	{ id: "none", label: "None" },
	{
		id: "studs",
		label: "Studs",
		layers: {
			earrings: `<circle cx="80" cy="127" r="3.5" fill="{acc}"/><circle cx="176" cy="127" r="3.5" fill="{acc}"/>`,
		},
	},
	{
		id: "hoops",
		label: "Hoops",
		layers: {
			earrings: `<circle cx="80" cy="134" r="7" fill="none" stroke="{acc}" stroke-width="2.5"/><circle cx="176" cy="134" r="7" fill="none" stroke="{acc}" stroke-width="2.5"/>`,
		},
	},
	{
		id: "drops",
		label: "Drops",
		layers: {
			earrings: `<path d="M80 126L80 134" stroke="{acc}" stroke-width="2"/><circle cx="80" cy="138" r="4.5" fill="{acc}"/><path d="M176 126L176 134" stroke="{acc}" stroke-width="2"/><circle cx="176" cy="138" r="4.5" fill="{acc}"/>`,
		},
	},
];

const ACCESSORY_COLORS: StudioOption[] = [
	["black", "Black", "#1F2937", "#0B1220"],
	["silver", "Silver", "#C0C7D1", "#8B95A3"],
	["gold", "Gold", "#E3B341", "#B88A1F"],
	["red", "Red", "#DC2626", "#991B1B"],
	["blue", "Blue", "#2563EB", "#1E40AF"],
	["green", "Green", "#16A34A", "#166534"],
	["pink", "Pink", "#EC4899", "#BE185D"],
	["white", "White", "#F3F4F6", "#C9CED6"],
	["brown", "Brown", "#8B5E3C", "#6B4429"],
	["purple", "Purple", "#7C3AED", "#5B21B6"],
].map(([id, label, acc, accShade]) => ({
	id: id as string,
	label: label as string,
	colors: { acc: acc as string, accShade: accShade as string },
}));

// ── backgrounds ──────────────────────────────────────────────────────────────

const RECT = (fill: string, extra = "") =>
	`<rect width="256" height="256" fill="${fill}"${extra}/>`;

/** Fixed pseudo-random confetti positions (same on every platform). */
function confetti(): string {
	let out = "";
	let seed = 7;
	for (let i = 0; i < 28; i++) {
		seed = (seed * 9301 + 49297) % 233280;
		const x = Math.round((seed / 233280) * 248);
		seed = (seed * 9301 + 49297) % 233280;
		const y = Math.round((seed / 233280) * 248);
		out +=
			i % 2
				? `<circle cx="${x}" cy="${y}" r="3.5" fill="{bg2}"/>`
				: `<rect x="${x}" y="${y}" width="8" height="4" rx="2" transform="rotate(${(i * 37) % 180} ${x} ${y})" fill="{bg2}"/>`;
	}
	return out;
}

const BACKGROUNDS: StudioOption[] = [
	{ id: "solid", label: "Solid", layers: { background: RECT("{bg1}") } },
	{
		id: "gradient",
		label: "Gradient",
		layers: {
			background: `<defs><linearGradient id="mmBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient></defs>${RECT("url(#mmBg)")}`,
		},
	},
	{
		id: "radial",
		label: "Glow",
		layers: {
			background: `<defs><radialGradient id="mmBg" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="{bg2}"/><stop offset="1" stop-color="{bg1}"/></radialGradient></defs>${RECT("url(#mmBg)")}`,
		},
	},
	{
		id: "dots",
		label: "Dots",
		layers: {
			background: `<defs><pattern id="mmBg" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="3.5" fill="{bg2}"/></pattern></defs>${RECT("{bg1}")}${RECT("url(#mmBg)")}`,
		},
	},
	{
		id: "stripes",
		label: "Stripes",
		layers: {
			background: `<defs><pattern id="mmBg" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="28" fill="{bg2}"/></pattern></defs>${RECT("{bg1}")}${RECT("url(#mmBg)", ' opacity=".55"')}`,
		},
	},
	{
		id: "grid",
		label: "Grid",
		layers: {
			background: `<defs><pattern id="mmBg" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0L0 0L0 32" fill="none" stroke="{bg2}" stroke-width="2"/></pattern></defs>${RECT("{bg1}")}${RECT("url(#mmBg)", ' opacity=".7"')}`,
		},
	},
	{
		id: "waves",
		label: "Waves",
		layers: {
			background: `${RECT("{bg1}")}<path d="M0 170C40 150 80 190 128 170C176 150 216 190 256 170L256 256L0 256Z" fill="{bg2}" opacity=".55"/><path d="M0 206C44 186 84 226 128 206C172 186 212 226 256 206L256 256L0 256Z" fill="{bg2}"/>`,
		},
	},
	{
		id: "blobs",
		label: "Abstract",
		layers: {
			background: `${RECT("{bg1}")}<path d="M-20 60C20 0 90 20 80 70C70 120 10 120 -20 90Z" fill="{bg2}" opacity=".75"/><path d="M190 -10C250 -10 280 50 250 90C220 130 170 90 172 50C174 20 170 -10 190 -10Z" fill="{bg2}" opacity=".5"/><circle cx="222" cy="200" r="40" fill="{bg2}" opacity=".6"/><circle cx="30" cy="210" r="18" fill="{bg2}" opacity=".45"/>`,
		},
	},
	{
		id: "confetti",
		label: "Confetti",
		layers: { background: `${RECT("{bg1}")}${confetti()}` },
	},
	{
		id: "studio",
		label: "Studio",
		layers: {
			background: `<defs><radialGradient id="mmBg" cx=".5" cy=".35" r=".85"><stop offset="0" stop-color="{bg1}"/><stop offset=".75" stop-color="{bg2}"/></radialGradient></defs>${RECT("url(#mmBg)")}<ellipse cx="128" cy="250" rx="120" ry="26" fill="#000" opacity=".12"/>`,
		},
	},
	{
		id: "office",
		label: "Office",
		layers: {
			background: `${RECT("{bg1}")}<rect x="22" y="26" width="92" height="104" rx="6" fill="{bg2}" opacity=".9"/><path d="M68 26L68 130M22 78L114 78" stroke="{bg1}" stroke-width="5"/><rect x="150" y="56" width="90" height="8" rx="3" fill="{bg2}"/><rect x="156" y="30" width="10" height="26" fill="{bg2}" opacity=".8"/><rect x="170" y="36" width="9" height="20" fill="{bg2}" opacity=".6"/><rect x="183" y="28" width="12" height="28" fill="{bg2}" opacity=".8"/><circle cx="222" cy="44" r="10" fill="{bg2}" opacity=".7"/>`,
		},
	},
	{
		id: "skyline",
		label: "City",
		layers: {
			background: `${RECT("{bg1}")}<path d="M0 256L0 170L22 170L22 140L44 140L44 178L60 178L60 120L84 120L84 160L100 160L100 132L118 132L118 256Z" fill="{bg2}" opacity=".8"/><path d="M138 256L138 150L156 150L156 110L178 110L178 158L194 158L194 128L214 128L214 168L234 168L234 142L256 142L256 256Z" fill="{bg2}" opacity=".8"/>`,
		},
	},
	{
		id: "sunset",
		label: "Sunset",
		layers: {
			background: `<defs><linearGradient id="mmBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{bg1}"/><stop offset="1" stop-color="{bg2}"/></linearGradient></defs>${RECT("url(#mmBg)")}<circle cx="196" cy="150" r="34" fill="#FFD166" opacity=".9"/><path d="M0 200C60 170 120 210 180 186C220 170 240 180 256 188L256 256L0 256Z" fill="#000" opacity=".18"/>`,
		},
	},
	{
		id: "space",
		label: "Space",
		layers: {
			background: `${RECT("#0B1026")}${RECT("{bg1}", ' opacity=".35"')}<circle cx="34" cy="40" r="2" fill="#fff"/><circle cx="70" cy="18" r="1.5" fill="#fff"/><circle cx="224" cy="30" r="2.2" fill="#fff"/><circle cx="200" cy="80" r="1.4" fill="#fff"/><circle cx="20" cy="120" r="1.6" fill="#fff"/><circle cx="240" cy="132" r="1.8" fill="#fff"/><circle cx="56" cy="88" r="1.2" fill="#fff"/><circle cx="216" cy="196" r="26" fill="{bg2}"/><ellipse cx="216" cy="196" rx="40" ry="8" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2" transform="rotate(-18 216 196)"/>`,
		},
	},
];

const BG_COLORS: StudioOption[] = [
	["indigo", "Indigo", "#6366F1"],
	["sky", "Sky", "#7DD3FC"],
	["teal", "Teal", "#2DD4BF"],
	["mint", "Mint", "#A7F3D0"],
	["lime", "Lime", "#D9F99D"],
	["sun", "Sun", "#FDE68A"],
	["peach", "Peach", "#FDBA74"],
	["coral", "Coral", "#FB7185"],
	["pink", "Pink", "#F9A8D4"],
	["lavender", "Lavender", "#C4B5FD"],
	["cream", "Cream", "#FEF3C7"],
	["white", "White", "#F8FAFC"],
	["slate", "Slate", "#475569"],
	["night", "Night", "#1E293B"],
].map(([id, label, color]) => ({
	id: id as string,
	label: label as string,
	colors: { c: color as string },
}));

const bgField = (id: string, label: string, slot: string): StudioField => ({
	id,
	label,
	group: "background",
	kind: "color",
	options: BG_COLORS.map((o) => ({
		id: o.id,
		label: o.label,
		colors: { [slot]: o.colors?.c as string },
	})),
});

// ── fields (order = editor order; also the order fragments stack within a layer)

export const FIELDS: StudioField[] = [
	{
		id: "base",
		label: "Character",
		group: "face",
		kind: "shape",
		focus: HEAD_FOCUS,
		options: BASES,
	},
	{
		id: "faceShape",
		label: "Face shape",
		group: "face",
		kind: "shape",
		focus: FACE_FOCUS,
		options: FACE_SHAPES,
	},
	{
		id: "skin",
		label: "Skin tone",
		group: "face",
		kind: "color",
		options: SKINS,
	},
	{
		id: "eyes",
		label: "Eyes",
		group: "face",
		kind: "shape",
		focus: EYES_FOCUS,
		options: EYES,
	},
	{
		id: "eyeColor",
		label: "Eye colour",
		group: "face",
		kind: "color",
		options: EYE_COLORS,
	},
	{
		id: "eyebrows",
		label: "Eyebrows",
		group: "face",
		kind: "shape",
		focus: EYES_FOCUS,
		options: EYEBROWS,
	},
	{
		id: "nose",
		label: "Nose",
		group: "face",
		kind: "shape",
		focus: MOUTH_FOCUS,
		options: NOSES,
	},
	{
		id: "mouth",
		label: "Mouth",
		group: "face",
		kind: "shape",
		focus: MOUTH_FOCUS,
		options: MOUTHS,
	},
	{
		id: "expression",
		label: "Expression",
		group: "expression",
		kind: "preset",
		focus: FACE_FOCUS,
		options: EXPRESSIONS,
	},
	{
		id: "pose",
		label: "Pose",
		group: "expression",
		kind: "shape",
		options: POSES,
	},
	{
		id: "hair",
		label: "Hairstyle",
		group: "hair",
		kind: "shape",
		focus: HEAD_FOCUS,
		options: HAIR,
	},
	{
		id: "hairColor",
		label: "Hair colour",
		group: "hair",
		kind: "color",
		options: HAIR_COLORS,
	},
	{
		id: "facialHair",
		label: "Facial hair",
		group: "hair",
		kind: "shape",
		focus: FACE_FOCUS,
		options: FACIAL_HAIR,
	},
	{
		id: "clothing",
		label: "Outfit",
		group: "clothing",
		kind: "shape",
		focus: BODY_FOCUS,
		options: CLOTHING,
	},
	{
		id: "clothingColor",
		label: "Outfit colour",
		group: "clothing",
		kind: "color",
		options: CLOTHING_COLORS,
	},
	{
		id: "neckwear",
		label: "Neckwear",
		group: "clothing",
		kind: "shape",
		focus: BODY_FOCUS,
		options: NECKWEAR,
	},
	{
		id: "glasses",
		label: "Glasses",
		group: "accessories",
		kind: "shape",
		focus: FACE_FOCUS,
		options: GLASSES,
	},
	{
		id: "headwear",
		label: "Hats & headphones",
		group: "accessories",
		kind: "shape",
		focus: HEAD_FOCUS,
		options: HEADWEAR,
	},
	{
		id: "earrings",
		label: "Earrings",
		group: "accessories",
		kind: "shape",
		focus: FACE_FOCUS,
		options: EARRINGS,
	},
	{
		id: "accessoryColor",
		label: "Accessory colour",
		group: "accessories",
		kind: "color",
		options: ACCESSORY_COLORS,
	},
	{
		id: "background",
		label: "Background",
		group: "background",
		kind: "shape",
		options: BACKGROUNDS,
	},
	bgField("bgColor", "Colour", "bg1"),
	bgField("bgColor2", "Second colour", "bg2"),
];

export const DEFAULT_SELECTIONS: Record<string, string> = {
	base: "human",
	faceShape: "round",
	skin: "medium",
	eyes: "round",
	eyeColor: "brown",
	eyebrows: "natural",
	nose: "button",
	mouth: "smile",
	expression: "smiling",
	pose: "straight",
	hair: "short",
	hairColor: "darkBrown",
	facialHair: "none",
	clothing: "hoodie",
	clothingColor: "blue",
	neckwear: "none",
	glasses: "none",
	headwear: "none",
	earrings: "none",
	accessoryColor: "black",
	background: "gradient",
	bgColor: "sky",
	bgColor2: "lavender",
};
