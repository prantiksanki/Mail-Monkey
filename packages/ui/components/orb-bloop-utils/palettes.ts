import type { BloopColor } from "./types";

export enum BloopPaletteName {
	blue = "blue",
	purple = "purple",
}

/** `main` fills the body, `mid` the wisps, `high` the bright cap, `low` the rim. */
export const BLOOP_PALETTES: Record<
	BloopPaletteName,
	{ main: BloopColor; low: BloopColor; mid: BloopColor; high: BloopColor }
> = {
	[BloopPaletteName.blue]: {
		main: [0.0, 0.48, 1.0],
		low: [0.0, 0.36, 0.88],
		mid: [0.32, 0.72, 1.0],
		high: [1.0, 0.98, 0.96],
	},
	[BloopPaletteName.purple]: {
		main: [0.416, 0.078, 0.769],
		low: [0.298, 0.055, 0.569],
		mid: [0.69, 0.49, 0.95],
		high: [0.99, 0.97, 1.0],
	},
};
