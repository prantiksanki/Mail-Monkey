"use client";

import { useEffect, useRef } from "react";

import { cn } from "../lib";

/*
 * Animated ASCII-art backgrounds on Canvas2D. A procedural source or a picture
 * is sampled once per cell, each cell is drawn as braille dots, characters,
 * blocks or code rain, and screen effects are layered on top.
 */

export type AsciiArtPreset =
	| "aurora"
	| "amber"
	| "violet"
	| "wave"
	| "gate"
	| "voxel";

type Rgb = [number, number, number];

interface Look {
	mode: "braille" | "binary" | "rain" | "ascii" | "voxel";
	source: "aurora" | "waves" | "silk" | "image";
	/** The picture behind an "image" source */
	image?: { src: string; fit: "contain" | "cover" };
	/** Cell size in pixels, 14 unless given */
	cell?: number;
	/** Characters from dim to bright, for "ascii" */
	glyphs?: string;
	/** Added to a picture's brightness, 0-1 */
	brightness?: number;
	/** Multiplies a picture's contrast */
	contrast?: number;
	/** Dark to light */
	colors: string[];
	tint: string;
	tintAlpha: number;
	tintBlend: GlobalCompositeOperation;
	/** Source movement, 0-1 */
	speed: number;
	/** Share of cells drawn */
	coverage: number;
	flicker: number;
	/** Post effects, 0-1. Zero turns one off. */
	scanLines: number;
	vignette: number;
	bloom: number;
	chromatic: number;
	grain: number;
	glitch: number;
}

/** No screen effects; a look turns on the ones it wants. */
const PLAIN = {
	flicker: 0,
	scanLines: 0,
	vignette: 0,
	bloom: 0,
	chromatic: 0,
	grain: 0,
	glitch: 0,
	tint: "#000000",
	tintAlpha: 0,
	tintBlend: "multiply" as const,
};

const CRT = {
	coverage: 0.96,
	flicker: 0.6,
	scanLines: 0.28,
	vignette: 0.38,
	bloom: 0.6,
	chromatic: 0.4,
	grain: 0.4,
	glitch: 0.2,
};

const LOOKS: Record<AsciiArtPreset, Look> = {
	/** "Granite Aurora Braille" */
	aurora: {
		...CRT,
		mode: "braille",
		source: "aurora",
		colors: ["#0a0a12", "#5b2a86", "#d64fa8", "#ffc2e2"],
		tint: "#3ca6ff",
		tintAlpha: 0.2,
		tintBlend: "soft-light",
		speed: 0.4,
	},
	/** "Ember Silk Terminal", recoloured to the app's purple */
	violet: {
		...CRT,
		mode: "binary",
		source: "silk",
		colors: ["#150829", "#8b2cf0", "#b45cff", "#cf9bff"],
		tint: "#8b5cf6",
		tintAlpha: 0.2,
		tintBlend: "soft-light",
		speed: 0.4,
		// A colour split would add red and blue fringes to the purple.
		chromatic: 0,
	},
	/** "Violet ASCII Wave Hero Background" */
	wave: {
		...PLAIN,
		mode: "ascii",
		source: "silk",
		glyphs: ".:-=+*#%@",
		cell: 12,
		colors: ["#140b2e", "#3c02a4", "#6d4aff", "#a48bff", "#d5c9ff"],
		tint: "#6d4aff",
		tintAlpha: 0.25,
		speed: 0.3,
		coverage: 1,
		bloom: 0.2,
		vignette: 0.35,
	},
	/** "Gate ASCII": a picture rebuilt from tiny ones and zeros */
	gate: {
		...PLAIN,
		mode: "ascii",
		source: "image",
		image: { src: "/images/mailmonkey-icon.png", fit: "contain" },
		cell: 3,
		colors: ["#06070f", "#3ca6ff"],
		contrast: 1.58,
		speed: 1,
		coverage: 0.85,
	},
	/** "tana": a picture rebuilt from blocks */
	voxel: {
		...PLAIN,
		mode: "voxel",
		source: "image",
		image: { src: "/images/preview-walls/background.jpg", fit: "cover" },
		cell: 16,
		colors: ["#041016", "#1cc4cc"],
		brightness: 0.12,
		contrast: 1.15,
		speed: 1,
		coverage: 1,
		bloom: 0.25,
		vignette: 0.38,
	},
	/** "Amber ASCII Code Rain" */
	amber: {
		mode: "rain",
		source: "waves",
		colors: ["#2b1a06", "#b86e00", "#f5b944", "#2b1a06"],
		tint: "#f5b944",
		tintAlpha: 1,
		tintBlend: "color",
		speed: 0.14,
		coverage: 1,
		flicker: 0,
		scanLines: 0.3,
		vignette: 0,
		bloom: 0.3,
		chromatic: 0,
		grain: 0,
		glitch: 0,
	},
};

const FRAME_MS = 1000 / 20;
const RAIN_GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789:=*+<>";
/** Ordered thresholds for the 2 x 4 dots of a braille cell. */
const BRAILLE = [0.06, 0.56, 0.31, 0.81, 0.69, 0.19, 0.94, 0.44];

const hash = (a: number, b: number) => {
	const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
	return value - Math.floor(value);
};

const toRgb = (hex: string): Rgb => {
	const value = Number.parseInt(hex.slice(1), 16);
	return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};

const ramp = (stops: Rgb[], amount: number): Rgb => {
	const position = Math.min(0.999, Math.max(0, amount)) * (stops.length - 1);
	const index = Math.floor(position);
	const mix = position - index;
	const from = stops[index] ?? [0, 0, 0];
	const to = stops[index + 1] ?? from;
	return [
		from[0] + (to[0] - from[0]) * mix,
		from[1] + (to[1] - from[1]) * mix,
		from[2] + (to[2] - from[2]) * mix,
	];
};

/** Brightness of the procedural source at a point, 0-1. */
function sample(
	source: Exclude<Look["source"], "image">,
	x: number,
	y: number,
	t: number,
) {
	if (source === "aurora") {
		let light = 0;
		for (let band = 0; band < 3; band++) {
			const phase = t * (1 + band * 0.3) + band * 2;
			const centre =
				0.22 +
				band * 0.27 +
				0.12 * Math.sin(x * (3 + band) + phase) +
				0.06 * Math.sin(x * 8 - phase * 1.4);
			const distance = (y - centre) / 0.11;
			// Curtains hang further below a band than above it.
			const spread = distance > 0 ? 0.45 : 1.6;
			const streak = 0.82 + 0.18 * Math.sin(x * 11 + band * 4 + t * 2);
			light += Math.exp(-distance * distance * spread) * streak * 0.9;
		}
		return light;
	}
	if (source === "silk") {
		const warp = Math.sin(y * 3.2 + t * 0.8) + Math.sin(x * 2.4 - t * 0.6);
		const fold = Math.sin(x * 5 + y * 3 + warp * 1.6 + t);
		const sheen = Math.sin(x * 2 - y * 6 + warp + t * 0.7);
		return 0.5 + 0.34 * fold + 0.18 * sheen;
	}
	const first = Math.sin(y * 9 + Math.sin(x * 4 + t * 2) * 1.8 + t * 3);
	const second = Math.sin(y * 4 - x * 3 - t * 2);
	return 0.5 + 0.3 * first + 0.2 * second;
}

const buffer = (width: number, height: number) => {
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, width);
	canvas.height = Math.max(1, height);
	return canvas;
};

function createRenderer(
	canvas: HTMLCanvasElement,
	look: Look,
	bare: boolean,
	onReady: () => void,
) {
	const context = canvas.getContext("2d");
	if (!context) {
		return null;
	}
	const CELL = look.cell ?? 14;
	const stops = look.colors.map(toRgb);
	const bright = ramp(stops, 0.66);

	const noise = buffer(128, 128);
	const noiseContext = noise.getContext("2d");
	if (noiseContext) {
		const pixels = noiseContext.createImageData(128, 128);
		for (let i = 0; i < pixels.data.length; i += 4) {
			const value = Math.floor(Math.random() * 255);
			pixels.data.set([value, value, value, 255], i);
		}
		noiseContext.putImageData(pixels, 0, 0);
	}
	const grain = context.createPattern(noise, "repeat");

	let width = 0;
	let height = 0;
	let ratio = 1;
	let cols = 0;
	let rows = 0;
	let layer = buffer(1, 1);
	let small = buffer(1, 1);
	let fringe = buffer(1, 1);

	/** One pixel of the picture per cell. */
	let picture: Uint8ClampedArray | null = null;
	const image = look.image ? new Image() : null;
	const samplePicture = () => {
		if (!image?.naturalWidth || !cols || !rows || !look.image) {
			return;
		}
		const grid = buffer(cols, rows);
		const draw = grid.getContext("2d", { willReadFrequently: true });
		if (!draw) {
			return;
		}
		const cover = look.image.fit === "cover";
		const across = cols / image.naturalWidth;
		const down = rows / image.naturalHeight;
		// A contained picture keeps a margin around it.
		const scale = cover
			? Math.max(across, down)
			: Math.min(across, down) * 0.84;
		const w = image.naturalWidth * scale;
		const h = image.naturalHeight * scale;
		draw.drawImage(image, (cols - w) / 2, (rows - h) / 2, w, h);
		picture = draw.getImageData(0, 0, cols, rows).data;
	};

	const drawPicture = (draw: CanvasRenderingContext2D, time: number) => {
		if (!picture) {
			return;
		}
		const contrast = look.contrast ?? 1;
		const lift = (look.brightness ?? 0) * 255;
		const t = time * look.speed;
		draw.font = `bold ${CELL + 1}px ui-monospace, monospace`;

		for (let col = 0; col < cols; col++) {
			for (let row = 0; row < rows; row++) {
				const at = (row * cols + col) * 4;
				if (
					(picture[at + 3] ?? 0) < 90 ||
					hash(col, row) > look.coverage
				) {
					continue;
				}
				// A wave runs across the picture, lifting and lighting cells.
				const wave = Math.sin((col + row) * CELL * 0.045 - t * 5);
				const adjust = (value: number) =>
					(value - 128) * contrast + 128 + lift + wave * 18;
				const r = adjust(picture[at] ?? 0);
				const g = adjust(picture[at + 1] ?? 0);
				const b = adjust(picture[at + 2] ?? 0);
				const paint = (shade: number) => {
					const [x, y, z] = [r, g, b].map((value) =>
						Math.round(Math.min(255, Math.max(0, value * shade))),
					);
					draw.fillStyle = `rgb(${x},${y},${z})`;
				};
				const left = col * CELL;
				const top = row * CELL;

				if (look.mode === "voxel") {
					const depth = CELL * 0.28;
					const side = CELL - depth - 1;
					const y = top + depth - wave * 2.5;
					paint(1);
					draw.fillRect(left, y, side, side);
					paint(1.35);
					draw.beginPath();
					draw.moveTo(left, y);
					draw.lineTo(left + depth, y - depth);
					draw.lineTo(left + depth + side, y - depth);
					draw.lineTo(left + side, y);
					draw.fill();
					paint(0.55);
					draw.beginPath();
					draw.moveTo(left + side, y);
					draw.lineTo(left + side + depth, y - depth);
					draw.lineTo(left + side + depth, y - depth + side);
					draw.lineTo(left + side, y + side);
					draw.fill();
					continue;
				}
				paint(1.15);
				const change = Math.floor(time * 2 + hash(col, row) * 7);
				draw.fillText(
					hash(col + change, row) > 0.5 ? "1" : "0",
					left + CELL / 2,
					top + CELL / 2 + wave * 1.5,
				);
			}
		}
	};

	const resize = () => {
		ratio = 1;
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		cols = Math.ceil(width / CELL);
		rows = Math.ceil(height / CELL);
		canvas.width = Math.max(1, Math.round(width * ratio));
		canvas.height = Math.max(1, Math.round(height * ratio));
		layer = buffer(canvas.width, canvas.height);
		fringe = buffer(canvas.width, canvas.height);
		small = buffer(
			Math.round(canvas.width / 8),
			Math.round(canvas.height / 8),
		);
		samplePicture();
	};

	if (image && look.image) {
		image.onload = () => {
			samplePicture();
			onReady();
		};
		image.src = look.image.src;
	}

	/** The background colour and one shape per cell. */
	const drawCells = (time: number) => {
		const draw = layer.getContext("2d");
		if (!draw) {
			return;
		}
		draw.setTransform(ratio, 0, 0, ratio, 0, 0);
		if (bare) {
			draw.clearRect(0, 0, width, height);
		} else {
			draw.fillStyle = look.colors[0] ?? "#000000";
			draw.fillRect(0, 0, width, height);
		}
		draw.textAlign = "center";
		draw.textBaseline = "middle";

		const { source } = look;
		if (source === "image") {
			drawPicture(draw, time);
			return;
		}

		const t = time * look.speed * 1.6;
		const tick = Math.floor(time * 10);

		for (let col = 0; col < cols; col++) {
			for (let row = 0; row < rows; row++) {
				if (hash(col, row) > look.coverage) {
					continue;
				}
				const u = (col + 0.5) / cols;
				const v = (row + 0.5) / rows;
				// 115% contrast around the middle.
				let value =
					(sample(source, u, v, t) - 0.5) * 1.15 +
					0.5 +
					(hash(col + 7, row + 3) - 0.5) * 0.1;
				value = Math.min(1, Math.max(0, value));
				const left = col * CELL;
				const top = row * CELL;

				if (look.mode === "rain") {
					const trail = 8 + hash(col, 2) * 14;
					const speed = 4 + hash(col, 1) * 7;
					const length = rows + trail + 6;
					const head =
						(time * speed + hash(col, 5) * length) % length;
					const behind = head - row;
					const fall =
						behind >= 0 && behind < trail ? 1 - behind / trail : 0;
					const alpha = Math.min(1, fall * 0.9 + value * 0.28);
					if (alpha < 0.04) {
						continue;
					}
					const swap = Math.floor(time * 3 + hash(col, row) * 9);
					const glyph =
						RAIN_GLYPHS[
							Math.floor(
								hash(col + swap, row) * RAIN_GLYPHS.length,
							)
						] ?? "0";
					draw.font = `${CELL - 2}px ui-monospace, monospace`;
					draw.fillStyle =
						behind >= 0 && behind < 1
							? "rgb(255,246,222)"
							: `rgba(${bright[0]},${bright[1]},${bright[2]},${alpha.toFixed(2)})`;
					draw.fillText(glyph, left + CELL / 2, top + CELL / 2);
					continue;
				}

				// Edge emphasis: cells where the source changes fast glow more.
				const edge = Math.abs(
					value - sample(source, u + 1 / cols, v, t),
				);
				const flick =
					1 + (hash(col + tick, row - tick) - 0.5) * look.flicker;
				const level = Math.min(1, (value + edge * 0.8) * flick);
				if (level < 0.08) {
					continue;
				}
				const [r, g, b] = ramp(stops, 0.2 + level * 0.8);
				draw.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;

				if (look.mode === "braille") {
					for (let dot = 0; dot < 8; dot++) {
						if (level > (BRAILLE[dot] ?? 1)) {
							draw.fillRect(
								left + 3 + (dot % 2) * 5,
								top + 1 + Math.floor(dot / 2) * 3.3,
								2.8,
								2.8,
							);
						}
					}
					continue;
				}
				if (look.mode === "ascii") {
					const glyphs = look.glyphs ?? ".:-=+*#%@";
					const step = Math.floor(level * (glyphs.length - 0.01));
					draw.font = `600 ${CELL}px ui-monospace, monospace`;
					draw.fillText(
						glyphs[step] ?? ".",
						left + CELL / 2,
						top + CELL / 2,
					);
					continue;
				}
				const change = Math.floor(time * 2 + hash(col, row) * 6);
				draw.font = `600 ${Math.round(7 + level * 8)}px ui-monospace, monospace`;
				draw.fillText(
					hash(col + change, row) > 0.5 ? "1" : "0",
					left + CELL / 2,
					top + CELL / 2,
				);
			}
		}
	};

	const addChromatic = () => {
		const draw = fringe.getContext("2d");
		if (!draw) {
			return;
		}
		const offset = look.chromatic * 2 * ratio;
		context.globalCompositeOperation = "source-over";
		context.fillStyle = "#000000";
		context.fillRect(0, 0, canvas.width, canvas.height);
		const channels: [string, number][] = [
			["#ff0000", -offset],
			["#00ff00", 0],
			["#0000ff", offset],
		];
		for (const [colour, shift] of channels) {
			draw.globalCompositeOperation = "source-over";
			draw.drawImage(layer, 0, 0);
			draw.globalCompositeOperation = "multiply";
			draw.fillStyle = colour;
			draw.fillRect(0, 0, fringe.width, fringe.height);
			context.globalCompositeOperation = "lighter";
			context.drawImage(fringe, shift, 0);
		}
		context.globalCompositeOperation = "source-over";
	};

	const render = (time: number) => {
		if (!width || !height) {
			return;
		}
		drawCells(time);
		context.setTransform(1, 0, 0, 1, 0, 0);
		context.globalAlpha = 1;
		// Only the shapes, so whatever is behind the canvas shows through.
		if (bare) {
			context.clearRect(0, 0, canvas.width, canvas.height);
			context.drawImage(layer, 0, 0);
			return;
		}
		if (look.chromatic) {
			addChromatic();
		} else {
			context.globalCompositeOperation = "source-over";
			context.drawImage(layer, 0, 0);
		}

		context.globalCompositeOperation = look.tintBlend;
		context.globalAlpha = look.tintAlpha;
		context.fillStyle = look.tint;
		context.fillRect(0, 0, canvas.width, canvas.height);

		// Bloom: a shrunken copy stretched back over the top reads as a glow.
		const glow = small.getContext("2d");
		if (look.bloom && glow) {
			glow.drawImage(canvas, 0, 0, small.width, small.height);
			context.globalCompositeOperation = "lighter";
			context.globalAlpha = look.bloom * 0.7;
			context.drawImage(small, 0, 0, canvas.width, canvas.height);
		}

		context.globalCompositeOperation = "source-over";
		context.globalAlpha = 1;

		// A slice of the picture jumps sideways now and then.
		if (look.glitch && time % 2.4 < 0.16) {
			const seed = Math.floor(time / 2.4);
			for (let i = 0; i < 3; i++) {
				const y = Math.floor(hash(seed, i) * canvas.height);
				const slice = Math.ceil((4 + hash(i, seed) * 18) * ratio);
				const shift = (hash(seed + i, 4) - 0.5) * 90 * look.glitch;
				context.drawImage(
					canvas,
					0,
					y,
					canvas.width,
					slice,
					shift * ratio,
					y,
					canvas.width,
					slice,
				);
			}
		}

		if (look.scanLines) {
			context.fillStyle = `rgba(0,0,0,${look.scanLines})`;
			const gap = Math.max(3, Math.round(3 * ratio));
			for (let y = 0; y < canvas.height; y += gap) {
				context.fillRect(0, y, canvas.width, 1);
			}
		}

		if (look.grain && grain) {
			const x = Math.random() * 128;
			const y = Math.random() * 128;
			context.globalAlpha = look.grain * 0.12;
			context.fillStyle = grain;
			context.translate(-x, -y);
			context.fillRect(x, y, canvas.width, canvas.height);
			context.setTransform(1, 0, 0, 1, 0, 0);
			context.globalCompositeOperation = "source-over";
			context.globalAlpha = 1;
		}

		if (look.vignette) {
			const cx = canvas.width / 2;
			const cy = canvas.height / 2;
			const reach = Math.hypot(cx, cy);
			const shade = context.createRadialGradient(
				cx,
				cy,
				reach * 0.35,
				cx,
				cy,
				reach,
			);
			shade.addColorStop(0, "rgba(0,0,0,0)");
			shade.addColorStop(1, `rgba(0,0,0,${look.vignette * 1.6})`);
			context.fillStyle = shade;
			context.fillRect(0, 0, canvas.width, canvas.height);
		}
	};

	return { resize, render };
}

/**
 * Fills its positioned parent. Animates only while on screen, and holds a still
 * frame when reduced motion is asked for.
 */
export function AsciiArt({
	preset,
	bare = false,
	still = false,
	color,
	className,
}: {
	preset: AsciiArtPreset;
	/** Draws the shapes alone, with no background or screen effects */
	bare?: boolean;
	/** Draws one frame and stops */
	still?: boolean;
	/** Draws a procedural look in this one hex colour */
	color?: string;
	className?: string;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const frozen =
			still ||
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const look = color
			? { ...LOOKS[preset], colors: [color, color, color, color] }
			: LOOKS[preset];
		// A picture that arrives late still shows when nothing is animating.
		const renderer =
			canvas &&
			createRenderer(canvas, look, bare, () => {
				if (frozen) {
					renderer?.render(6);
				}
			});
		if (!canvas || !renderer) {
			return;
		}
		let frame = 0;
		let last = 0;
		let onScreen = true;

		const loop = (now: number) => {
			frame = requestAnimationFrame(loop);
			if (onScreen && now - last >= FRAME_MS) {
				last = now;
				renderer.render(now / 1000);
			}
		};

		const sizes = new ResizeObserver(() => {
			renderer.resize();
			renderer.render(frozen ? 6 : performance.now() / 1000);
		});
		sizes.observe(canvas);
		const visibility = new IntersectionObserver(([entry]) => {
			onScreen = entry?.isIntersecting ?? true;
		});
		visibility.observe(canvas);
		if (!frozen) {
			frame = requestAnimationFrame(loop);
		}

		return () => {
			cancelAnimationFrame(frame);
			sizes.disconnect();
			visibility.disconnect();
		};
	}, [preset, bare, still, color]);

	return (
		<canvas
			ref={canvasRef}
			className={cn(
				"pointer-events-none absolute inset-0 size-full",
				className,
			)}
		/>
	);
}
