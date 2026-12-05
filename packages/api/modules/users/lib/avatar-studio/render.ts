import sharp from "sharp";
import { composeAvatarSvg } from "./compose";

/** Saved profile pictures: crisp on a profile page, small in chat lists. */
export const STUDIO_PNG_SIZE = 384;

/** The studio avatar as an optimized PNG (drawn from the selections only). */
export async function renderStudioPng(
	selections: Record<string, string>,
): Promise<Buffer> {
	const svg = composeAvatarSvg(selections, { size: STUDIO_PNG_SIZE });
	return sharp(Buffer.from(svg))
		.png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 })
		.toBuffer();
}
