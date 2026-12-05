import {
	normalizeSelections,
	type StudioSelections,
} from "./avatar-studio/compose";
import { type AvatarConfig, avatarConfigSchema } from "./avatar-styles";

/**
 * What `User.avatarConfig` holds. It started as the classic (DiceBear)
 * settings object; it now keeps both editors' settings so switching between
 * them never loses either:
 *
 *   { active: "studio" | "classic", classic: {...} | null, studio: {...} | null }
 *
 * Older rows (a bare classic config) still read correctly.
 */
export interface AvatarSettings {
	active: "classic" | "studio" | null;
	classic: AvatarConfig | null;
	studio: StudioSelections | null;
}

function parseClassic(raw: unknown): AvatarConfig | null {
	const parsed = avatarConfigSchema.safeParse(raw);
	return parsed.success ? parsed.data : null;
}

export function readAvatarSettings(raw: unknown): AvatarSettings {
	const obj =
		raw && typeof raw === "object"
			? (raw as Record<string, unknown>)
			: null;
	if (obj && ("studio" in obj || "classic" in obj)) {
		return {
			active:
				obj.active === "studio" || obj.active === "classic"
					? obj.active
					: null,
			classic: parseClassic(obj.classic),
			studio:
				obj.studio && typeof obj.studio === "object"
					? normalizeSelections(obj.studio)
					: null,
		};
	}
	const classic = parseClassic(raw);
	return { active: classic ? "classic" : null, classic, studio: null };
}

/** The new stored value after saving one editor's settings. */
export function writeAvatarSettings(
	previous: unknown,
	update:
		| { active: "classic"; classic: AvatarConfig }
		| { active: "studio"; studio: StudioSelections },
): AvatarSettings {
	const current = readAvatarSettings(previous);
	return update.active === "classic"
		? { ...current, active: "classic", classic: update.classic }
		: {
				...current,
				active: "studio",
				studio: normalizeSelections(update.studio),
			};
}
