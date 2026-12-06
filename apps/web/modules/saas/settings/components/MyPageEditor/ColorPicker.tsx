"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@repo/ui/components/popover";
import { CheckIcon, ChevronDownIcon, SparklesIcon } from "lucide-react";
import {
	type ReactNode,
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { HEX_COLOR } from "./types";

export interface SwatchGroup {
	label: string;
	colors: string[];
}

export interface GradientOption {
	value: string;
	label: string;
	image: string;
}

/** Page background palettes — light, pastel, professional and dark families. */
export const BACKGROUND_SWATCHES: SwatchGroup[] = [
	{
		label: "Light",
		colors: [
			"#FFFFFF",
			"#FAFAF9",
			"#F5F5F4",
			"#F8FAFC",
			"#FFFBEB",
			"#FDF2F8",
			"#F0FDF4",
			"#EFF6FF",
		],
	},
	{
		label: "Pastel",
		colors: [
			"#FDE2E4",
			"#FFE5D9",
			"#FFF1C1",
			"#E2F0CB",
			"#CDEDF6",
			"#DCD3FF",
			"#F3D9FA",
			"#D7F9F1",
		],
	},
	{
		label: "Professional",
		colors: [
			"#E7E5E4",
			"#D6D3D1",
			"#CBD5E1",
			"#1E3A8A",
			"#134E4A",
			"#3F3F46",
			"#7C2D12",
			"#4C1D95",
		],
	},
	{
		label: "Dark",
		colors: [
			"#0B0906",
			"#111111",
			"#18181B",
			"#0F172A",
			"#1C1917",
			"#052E16",
			"#1E1B4B",
			"#3B0764",
		],
	},
];

/** Text colours — neutrals first (most pages want one of these), then colours. */
export const TEXT_SWATCHES: SwatchGroup[] = [
	{
		label: "Neutrals",
		colors: [
			"#000000",
			"#111111",
			"#27272A",
			"#52525B",
			"#A1A1AA",
			"#E4E4E7",
			"#F5F5F5",
			"#FFFFFF",
		],
	},
	{
		label: "Colours",
		colors: [
			"#1D4ED8",
			"#1E3A8A",
			"#B91C1C",
			"#15803D",
			"#6D28D9",
			"#C2410C",
			"#BE185D",
			"#A16207",
		],
	},
];

export const ACCENT_SWATCHES: SwatchGroup[] = [
	{
		label: "Accent",
		colors: [
			"#6E3BFF",
			"#2563EB",
			"#0891B2",
			"#059669",
			"#65A30D",
			"#EAB308",
			"#F97316",
			"#EF4444",
			"#EC4899",
			"#A855F7",
			"#111111",
			"#78716C",
		],
	},
];

const RECENT_KEY = "mailmonkey.recent-page-colors";
const MAX_RECENT = 12;

function readRecent(): string[] {
	try {
		const value = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
		return Array.isArray(value)
			? value.filter(
					(c): c is string =>
						typeof c === "string" && HEX_COLOR.test(c),
				)
			: [];
	} catch {
		return [];
	}
}

function rememberRecent(color: string) {
	try {
		const next = [color, ...readRecent().filter((c) => c !== color)].slice(
			0,
			MAX_RECENT,
		);
		localStorage.setItem(RECENT_KEY, JSON.stringify(next));
	} catch {
		// Storage unavailable (private mode) — recent colours just aren't kept.
	}
}

interface Hsv {
	h: number;
	s: number;
	v: number;
}

function hexToHsv(hex: string): Hsv {
	const n = Number.parseInt(hex.slice(1), 16);
	const r = ((n >> 16) & 255) / 255;
	const g = ((n >> 8) & 255) / 255;
	const b = (n & 255) / 255;
	const max = Math.max(r, g, b);
	const d = max - Math.min(r, g, b);
	let h = 0;
	if (d) {
		if (max === r) {
			h = ((g - b) / d) % 6;
		} else if (max === g) {
			h = (b - r) / d + 2;
		} else {
			h = (r - g) / d + 4;
		}
	}
	return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

function hsvToHex({ h, s, v }: Hsv): string {
	const f = (n: number) => {
		const k = (n + h / 60) % 6;
		const c = v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
		return Math.round(c * 255)
			.toString(16)
			.padStart(2, "0");
	};
	return `#${f(5)}${f(3)}${f(1)}`.toUpperCase();
}

/** Contrast-aware mark colour for a check drawn on top of a swatch. */
function markColor(hex: string) {
	const { v, s } = hexToHsv(hex);
	return v > 0.75 && s < 0.5 ? "#111111" : "#FFFFFF";
}

export function ColorPicker({
	label,
	value,
	onChange,
	swatches,
	automaticColor,
	quickColors,
	gradients,
	selectedGradient,
	onSelectGradient,
	renderSample,
	onOpen,
	onCancel,
}: {
	label: string;
	/** `#RRGGBB`, or null = automatic. */
	value: string | null;
	onChange: (value: string | null) => void;
	swatches: SwatchGroup[];
	/** Offer "Automatic" (null); this is the colour it currently resolves to. */
	automaticColor?: string;
	/** A few one-click colours shown next to the button. */
	quickColors?: string[];
	gradients?: GradientOption[];
	selectedGradient?: string | null;
	onSelectGradient?: (value: string) => void;
	renderSample?: (color: string) => ReactNode;
	/** Called as the picker opens — e.g. to snapshot the whole design. */
	onOpen?: () => void;
	/** Restores the state from before opening; defaults to the old colour. */
	onCancel?: () => void;
}) {
	const [open, setOpen] = useState(false);
	const [mode, setMode] = useState<"palettes" | "custom">("palettes");
	const [recent, setRecent] = useState<string[]>([]);
	const initial = useRef<string | null>(value);
	const shown = value ?? automaticColor ?? "#FFFFFF";
	const isAutomatic = value === null && automaticColor !== undefined;
	const id = label.toLowerCase().replace(/\s+/g, "-");

	const onOpenChange = (next: boolean) => {
		if (next) {
			initial.current = value;
			onOpen?.();
			setRecent(readRecent());
		} else if (value) {
			rememberRecent(value);
		}
		setOpen(next);
	};

	const cancel = () => {
		if (onCancel) {
			onCancel();
		} else {
			onChange(initial.current);
		}
		setOpen(false);
	};

	return (
		<div className="flex flex-col gap-2">
			<div className="flex items-center justify-between">
				<p className="font-medium text-sm">{label}</p>
				<span className="font-mono text-foreground/60 text-xs">
					{selectedGradient
						? "Gradient"
						: isAutomatic
							? `Automatic · ${shown}`
							: shown}
				</span>
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<Popover open={open} onOpenChange={onOpenChange}>
					<PopoverTrigger asChild>
						<button
							type="button"
							aria-label={`Choose ${label.toLowerCase()} colour`}
							data-testid={`color-trigger-${id}`}
							className="flex h-10 items-center gap-2 rounded-lg border border-border bg-background pr-2 pl-1 text-sm transition-colors hover:bg-muted"
						>
							<span
								className="size-8 rounded-md border border-black/10"
								style={{
									backgroundColor: shown,
									backgroundImage:
										selectedGradient && gradients
											? gradients.find(
													(g) =>
														g.value ===
														selectedGradient,
												)?.image
											: undefined,
								}}
							/>
							<ChevronDownIcon className="size-4 text-foreground/50" />
						</button>
					</PopoverTrigger>
					<PopoverContent
						align="start"
						className="w-[min(22rem,calc(100vw-2rem))] p-0"
					>
						<div className="flex max-h-[min(34rem,70vh)] flex-col">
							{renderSample && (
								<div className="border-b p-3">
									{renderSample(shown)}
								</div>
							)}
							<div
								className="flex gap-1 border-b p-2"
								role="tablist"
							>
								{(["palettes", "custom"] as const).map(
									(tab) => (
										<button
											key={tab}
											type="button"
											role="tab"
											aria-selected={mode === tab}
											onClick={() => setMode(tab)}
											className={cn(
												"flex-1 rounded-md px-3 py-1.5 font-medium text-sm capitalize transition-colors",
												mode === tab
													? "bg-primary/10 text-primary"
													: "text-foreground/60 hover:bg-muted",
											)}
										>
											{tab}
										</button>
									),
								)}
							</div>
							<div className="flex-1 overflow-y-auto p-3">
								{mode === "palettes" ? (
									<div className="flex flex-col gap-3">
										{automaticColor !== undefined && (
											<button
												type="button"
												onClick={() => onChange(null)}
												className={cn(
													"flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm transition-colors",
													isAutomatic &&
														!selectedGradient
														? "border-primary bg-primary/5"
														: "border-border hover:bg-muted",
												)}
											>
												<SparklesIcon className="size-4 text-primary" />
												<span className="flex-1">
													Automatic
													<span className="block text-foreground/50 text-xs">
														Matches your wallpaper (
														{automaticColor})
													</span>
												</span>
												{isAutomatic &&
													!selectedGradient && (
														<CheckIcon className="size-4 text-primary" />
													)}
											</button>
										)}
										{recent.length > 0 && (
											<SwatchRow
												label="Recent"
												colors={recent}
												selected={
													selectedGradient
														? null
														: value
												}
												onSelect={onChange}
											/>
										)}
										{swatches.map((group) => (
											<SwatchRow
												key={group.label}
												label={group.label}
												colors={group.colors}
												selected={
													selectedGradient
														? null
														: value
												}
												onSelect={onChange}
											/>
										))}
										{gradients && onSelectGradient && (
											<div>
												<p className="mb-1.5 text-foreground/60 text-xs">
													Gradients
												</p>
												<div className="grid grid-cols-4 gap-1.5">
													{gradients.map(
														(gradient) => (
															<button
																key={
																	gradient.value
																}
																type="button"
																title={
																	gradient.label
																}
																aria-label={`${gradient.label} gradient`}
																aria-pressed={
																	selectedGradient ===
																	gradient.value
																}
																onClick={() =>
																	onSelectGradient(
																		gradient.value,
																	)
																}
																className={cn(
																	"relative flex aspect-[4/3] items-end justify-center overflow-hidden rounded-md border pb-0.5 text-[10px] text-white",
																	selectedGradient ===
																		gradient.value
																		? "border-primary ring-2 ring-primary/40"
																		: "border-black/10",
																)}
																style={{
																	backgroundImage:
																		gradient.image,
																}}
															>
																<span className="drop-shadow">
																	{
																		gradient.label
																	}
																</span>
																{selectedGradient ===
																	gradient.value && (
																	<CheckIcon className="absolute top-1 right-1 size-3.5" />
																)}
															</button>
														),
													)}
												</div>
											</div>
										)}
									</div>
								) : (
									<CustomColor
										value={shown}
										onChange={onChange}
									/>
								)}
							</div>
							<div className="flex justify-end gap-2 border-t p-2">
								<Button
									variant="ghost"
									size="sm"
									onClick={cancel}
								>
									Cancel
								</Button>
								<Button
									size="sm"
									onClick={() => onOpenChange(false)}
								>
									Done
								</Button>
							</div>
						</div>
					</PopoverContent>
				</Popover>
				{quickColors?.map((color) => (
					<SwatchButton
						key={color}
						color={color}
						selected={!selectedGradient && value === color}
						onSelect={onChange}
						size="sm"
					/>
				))}
			</div>
		</div>
	);
}

function SwatchRow({
	label,
	colors,
	selected,
	onSelect,
}: {
	label: string;
	colors: string[];
	selected: string | null;
	onSelect: (color: string) => void;
}) {
	return (
		<div>
			<p className="mb-1.5 text-foreground/60 text-xs">{label}</p>
			<div className="grid grid-cols-8 gap-1.5">
				{colors.map((color) => (
					<SwatchButton
						key={color}
						color={color}
						selected={
							selected?.toUpperCase() === color.toUpperCase()
						}
						onSelect={onSelect}
					/>
				))}
			</div>
		</div>
	);
}

function SwatchButton({
	color,
	selected,
	onSelect,
	size = "md",
}: {
	color: string;
	selected: boolean;
	onSelect: (color: string) => void;
	size?: "sm" | "md";
}) {
	return (
		<button
			type="button"
			title={color}
			aria-label={color}
			aria-pressed={selected}
			data-testid={`swatch-${color}`}
			onClick={() => onSelect(color.toUpperCase())}
			className={cn(
				"flex items-center justify-center rounded-md border border-black/10 transition-transform hover:scale-110",
				size === "sm" ? "size-7" : "aspect-square w-full",
				selected &&
					"ring-2 ring-primary ring-offset-2 ring-offset-background",
			)}
			style={{ backgroundColor: color }}
		>
			{selected && (
				<CheckIcon
					className="size-3.5"
					style={{ color: markColor(color) }}
				/>
			)}
		</button>
	);
}

function CustomColor({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) {
	// Keep hue/saturation in local state: greys and black lose them in hex.
	const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
	const [hexDraft, setHexDraft] = useState(value);
	const area = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (hsvToHex(hsv) !== value.toUpperCase()) {
			setHsv(hexToHsv(value));
		}
		setHexDraft(value);
	}, [value]);

	const apply = (next: Hsv) => {
		setHsv(next);
		onChange(hsvToHex(next));
	};

	const pickFromArea = (event: ReactPointerEvent<HTMLDivElement>) => {
		const rect = area.current?.getBoundingClientRect();
		if (!rect) {
			return;
		}
		const s = Math.min(
			1,
			Math.max(0, (event.clientX - rect.left) / rect.width),
		);
		const v =
			1 -
			Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
		apply({ ...hsv, s, v });
	};

	return (
		<div className="flex flex-col gap-3">
			<div
				ref={area}
				role="slider"
				tabIndex={0}
				aria-label="Saturation and brightness"
				aria-valuetext={`Saturation ${Math.round(hsv.s * 100)}%, brightness ${Math.round(hsv.v * 100)}%`}
				aria-valuenow={Math.round(hsv.s * 100)}
				data-testid="color-spectrum"
				className="relative h-36 w-full cursor-crosshair touch-none rounded-lg"
				style={{
					backgroundColor: `hsl(${hsv.h} 100% 50%)`,
					backgroundImage:
						"linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)",
				}}
				onPointerDown={(event) => {
					event.currentTarget.setPointerCapture(event.pointerId);
					pickFromArea(event);
				}}
				onPointerMove={(event) => {
					if (event.buttons === 1) {
						pickFromArea(event);
					}
				}}
				onKeyDown={(event) => {
					const step = event.shiftKey ? 0.1 : 0.02;
					const moves: Record<string, Partial<Hsv>> = {
						ArrowLeft: { s: Math.max(0, hsv.s - step) },
						ArrowRight: { s: Math.min(1, hsv.s + step) },
						ArrowUp: { v: Math.min(1, hsv.v + step) },
						ArrowDown: { v: Math.max(0, hsv.v - step) },
					};
					const move = moves[event.key];
					if (move) {
						event.preventDefault();
						apply({ ...hsv, ...move });
					}
				}}
			>
				<span
					className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]"
					style={{
						left: `${hsv.s * 100}%`,
						top: `${(1 - hsv.v) * 100}%`,
						backgroundColor: value,
					}}
				/>
			</div>
			<label className="flex flex-col gap-1 text-foreground/60 text-xs">
				Hue
				<input
					type="range"
					min={0}
					max={359}
					value={Math.round(hsv.h)}
					onChange={(e) =>
						apply({ ...hsv, h: Number(e.target.value) })
					}
					className="h-3 w-full cursor-pointer appearance-none rounded-full"
					style={{
						background:
							"linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)",
					}}
					aria-label="Hue"
				/>
			</label>
			<div className="grid grid-cols-2 gap-3">
				<label className="flex flex-col gap-1 text-foreground/60 text-xs">
					Saturation {Math.round(hsv.s * 100)}%
					<input
						type="range"
						min={0}
						max={100}
						value={Math.round(hsv.s * 100)}
						onChange={(e) =>
							apply({ ...hsv, s: Number(e.target.value) / 100 })
						}
						className="w-full accent-primary"
						aria-label="Saturation"
					/>
				</label>
				<label className="flex flex-col gap-1 text-foreground/60 text-xs">
					Brightness {Math.round(hsv.v * 100)}%
					<input
						type="range"
						min={0}
						max={100}
						value={Math.round(hsv.v * 100)}
						onChange={(e) =>
							apply({ ...hsv, v: Number(e.target.value) / 100 })
						}
						className="w-full accent-primary"
						aria-label="Brightness"
					/>
				</label>
			</div>
			<details className="group rounded-lg border border-border">
				<summary className="cursor-pointer select-none px-3 py-2 text-foreground/70 text-xs">
					Advanced: HEX
				</summary>
				<div className="flex items-center gap-2 px-3 pb-3">
					<span
						className="size-8 shrink-0 rounded-md border border-black/10"
						style={{ backgroundColor: value }}
					/>
					<Input
						value={hexDraft}
						aria-label="HEX colour"
						aria-invalid={!HEX_COLOR.test(hexDraft)}
						maxLength={7}
						onChange={(e) => {
							const raw = e.target.value.trim();
							const next = raw.startsWith("#") ? raw : `#${raw}`;
							setHexDraft(next.toUpperCase());
							// Only a complete #RRGGBB reaches the page.
							if (HEX_COLOR.test(next)) {
								onChange(next.toUpperCase());
							}
						}}
						className="font-mono text-sm uppercase"
					/>
				</div>
				{!HEX_COLOR.test(hexDraft) && (
					<p className="px-3 pb-3 text-destructive text-xs">
						Use six hex digits, e.g. #1A2B3C.
					</p>
				)}
			</details>
		</div>
	);
}
