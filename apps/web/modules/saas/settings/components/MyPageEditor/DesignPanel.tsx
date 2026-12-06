"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { useConfirmationAlert } from "@saas/shared/components/ConfirmationAlertProvider";
import {
	AlignCenterIcon,
	AlignLeftIcon,
	CheckIcon,
	ImageIcon,
	RotateCcwIcon,
	SquareIcon,
	ZapIcon,
} from "lucide-react";
import { useRef } from "react";
import {
	ACCENT_SWATCHES,
	BACKGROUND_SWATCHES,
	ColorPicker,
	TEXT_SWATCHES,
} from "./ColorPicker";
import {
	BACKGROUND_OPTIONS,
	type BackgroundType,
	backgroundGradient,
	type DesignData,
	effectivePageColors,
	FONT_OPTIONS,
	PATTERN_OPTIONS,
	patternBackground,
	WALLPAPER_OPTIONS,
	wallpaperSwatchBackgroundImage,
} from "./types";

/** Static presets double as the background picker's gradient choices. */
const BACKGROUND_GRADIENTS = BACKGROUND_OPTIONS.filter(
	(option) => !option.animated,
).map((option) => ({
	value: option.value,
	label: option.label,
	image: backgroundGradient(option.value),
}));

const TEXT_SAMPLES = [
	"Welcome to my creative page",
	"Available for freelance projects",
	"Let's work together",
];

export function DesignPanel({
	data,
	onChange,
	onReset,
}: {
	data: DesignData;
	onChange: (data: DesignData) => void;
	/** Puts the default design in the editor (stored only on Save). */
	onReset?: () => void;
}) {
	const { confirm } = useConfirmationAlert();
	// The whole design as it was when a colour picker opened, for Cancel.
	const beforePicker = useRef<DesignData>(data);
	const pickerHistory = {
		onOpen: () => {
			beforePicker.current = data;
		},
		onCancel: () => onChange(beforePicker.current),
	};
	const colors = effectivePageColors(data);
	const fontStack =
		FONT_OPTIONS.find((f) => f.value === data.font)?.stack ??
		FONT_OPTIONS[0].stack;
	const automatic = effectivePageColors({
		...data,
		backgroundColor: null,
		textColor: null,
	});

	return (
		<div className="flex flex-col gap-6">
			<div className="flex flex-col gap-5">
				<p className="font-medium text-sm">Colors</p>
				<ColorPicker
					label="Background"
					value={data.backgroundColor}
					automaticColor={automatic.background}
					swatches={BACKGROUND_SWATCHES}
					quickColors={[
						"#FFFFFF",
						"#F5F5F4",
						"#FDE2E4",
						"#DCD3FF",
						"#0F172A",
						"#0B0906",
					]}
					gradients={BACKGROUND_GRADIENTS}
					selectedGradient={
						data.wallpaperStyle === "background"
							? data.backgroundType
							: null
					}
					onSelectGradient={(value) =>
						onChange({
							...data,
							wallpaperStyle: "background",
							backgroundType: value as BackgroundType,
						})
					}
					onChange={(backgroundColor) =>
						onChange({
							...data,
							backgroundColor,
							// A solid colour replaces a preset background (it
							// would be hidden under it otherwise).
							wallpaperStyle:
								data.wallpaperStyle === "background" &&
								backgroundColor
									? "fill"
									: data.wallpaperStyle,
						})
					}
					renderSample={(color) => (
						<div
							className="flex h-16 items-center justify-center rounded-lg border border-black/10 text-sm"
							style={{
								backgroundColor: color,
								color: colors.text,
								fontFamily: fontStack,
							}}
						>
							Your page background
						</div>
					)}
					{...pickerHistory}
				/>
				<ColorPicker
					label="Text"
					value={data.textColor}
					automaticColor={automatic.text}
					swatches={TEXT_SWATCHES}
					quickColors={[
						"#111111",
						"#3F3F46",
						"#71717A",
						"#FFFFFF",
						"#1E3A8A",
						"#6D28D9",
					]}
					onChange={(textColor) => onChange({ ...data, textColor })}
					renderSample={(color) => (
						<div
							className="flex flex-col gap-1 rounded-lg border border-black/10 p-3"
							style={{
								backgroundColor: colors.background,
								color,
								fontFamily: fontStack,
							}}
						>
							<p className="font-semibold">{TEXT_SAMPLES[0]}</p>
							<p className="text-sm">{TEXT_SAMPLES[1]}</p>
							<p className="text-sm opacity-80">
								{TEXT_SAMPLES[2]}
							</p>
						</div>
					)}
					{...pickerHistory}
				/>
				<ColorPicker
					label="Accent (buttons and highlights)"
					value={data.accentColor}
					swatches={ACCENT_SWATCHES}
					quickColors={[
						"#6E3BFF",
						"#2563EB",
						"#059669",
						"#F97316",
						"#EC4899",
						"#111111",
					]}
					onChange={(accentColor) =>
						onChange({
							...data,
							accentColor: accentColor ?? "#6E3BFF",
						})
					}
					renderSample={(color) => (
						<div
							className="flex items-center justify-center rounded-lg border border-black/10 p-3"
							style={{ backgroundColor: colors.background }}
						>
							<span
								className="rounded-full px-5 py-2 font-medium text-sm text-white"
								style={{
									backgroundColor: color,
									fontFamily: fontStack,
								}}
							>
								Book a call
							</span>
						</div>
					)}
					{...pickerHistory}
				/>
			</div>

			<div>
				<p className="mb-2 font-medium text-sm">Header</p>
				<div className="grid grid-cols-2 gap-2">
					<button
						type="button"
						onClick={() =>
							onChange({ ...data, headerLayout: "STANDARD" })
						}
						className={cn(
							"flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors",
							data.headerLayout === "STANDARD"
								? "border-primary bg-primary/5 text-primary"
								: "border-border text-foreground/70 hover:bg-muted",
						)}
					>
						<AlignCenterIcon className="size-4" />
						Classic
					</button>
					<button
						type="button"
						onClick={() =>
							onChange({ ...data, headerLayout: "COMPACT" })
						}
						className={cn(
							"flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors",
							data.headerLayout === "COMPACT"
								? "border-primary bg-primary/5 text-primary"
								: "border-border text-foreground/70 hover:bg-muted",
						)}
					>
						<AlignLeftIcon className="size-4" />
						Compact
					</button>
				</div>
			</div>

			<div>
				<p className="mb-2 font-medium text-sm">Buttons</p>
				<div className="grid grid-cols-3 gap-2">
					{(
						[
							{ value: "fill", label: "Fill" },
							{ value: "outline", label: "Outline" },
							{ value: "soft", label: "Soft" },
						] as const
					).map((option) => (
						<button
							key={option.value}
							type="button"
							onClick={() =>
								onChange({ ...data, buttonStyle: option.value })
							}
							className={cn(
								"flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm transition-colors",
								data.buttonStyle === option.value
									? "border-primary bg-primary/5 text-primary"
									: "border-border text-foreground/70 hover:bg-muted",
							)}
						>
							{data.buttonStyle === option.value ? (
								<CheckIcon className="size-3.5" />
							) : (
								<SquareIcon className="size-3.5" />
							)}
							{option.label}
						</button>
					))}
				</div>
			</div>

			<div>
				<p className="mb-2 font-medium text-sm">Font</p>
				<div className="grid grid-cols-2 gap-2">
					{FONT_OPTIONS.map((option) => (
						<button
							key={option.value}
							type="button"
							onClick={() =>
								onChange({ ...data, font: option.value })
							}
							style={{ fontFamily: option.stack }}
							className={cn(
								"rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
								data.font === option.value
									? "border-primary bg-primary/5 text-primary"
									: "border-border text-foreground/70 hover:bg-muted",
							)}
						>
							{option.label}
						</button>
					))}
				</div>
			</div>

			<div>
				<div className="mb-2 flex items-center justify-between">
					<p className="font-medium text-sm">Wallpaper strength</p>
					<span className="text-foreground/60 text-sm tabular-nums">
						{Math.round(data.wallpaperOpacity * 100)}%
					</span>
				</div>
				<input
					type="range"
					min={0}
					max={100}
					value={Math.round(data.wallpaperOpacity * 100)}
					onChange={(e) =>
						onChange({
							...data,
							wallpaperOpacity: Number(e.target.value) / 100,
						})
					}
					className="w-full accent-primary"
					aria-label="Wallpaper opacity"
				/>
			</div>

			<div>
				<p className="mb-2 font-medium text-sm">Wallpaper style</p>
				<div className="grid grid-cols-6 gap-2">
					{WALLPAPER_OPTIONS.map((option) => {
						const preview = wallpaperSwatchBackgroundImage(
							option.value,
							data.accentColor || "#6E3BFF",
							data.backgroundType,
						);
						return (
							<button
								key={option.value}
								type="button"
								disabled={option.locked}
								onClick={() =>
									onChange({
										...data,
										wallpaperStyle: option.value,
									})
								}
								className={cn(
									"flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-xs transition-colors",
									option.locked
										? "cursor-not-allowed border-border text-foreground/40"
										: data.wallpaperStyle === option.value
											? "border-primary text-primary"
											: "border-border text-foreground/70 hover:bg-muted",
								)}
							>
								<span
									className={cn(
										"relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md",
										preview || option.locked
											? "bg-[#0b0906]"
											: "bg-white",
									)}
									aria-hidden="true"
								>
									<span
										className="absolute inset-0"
										style={{ backgroundImage: preview }}
									/>
									{option.value === "pattern" && (
										<span
											className="absolute inset-0 opacity-50 mix-blend-overlay"
											style={patternBackground("noise")}
										/>
									)}
									{option.locked && (
										<>
											<ImageIcon className="relative size-4 text-white/70" />
											<span className="absolute top-0.5 right-0.5 flex size-3.5 items-center justify-center rounded-full bg-black/70">
												<ZapIcon className="size-2 fill-white text-white" />
											</span>
										</>
									)}
								</span>
								{option.label}
							</button>
						);
					})}
				</div>
			</div>

			{data.wallpaperStyle === "pattern" && (
				<div>
					<p className="mb-2 font-medium text-sm">Pattern</p>
					<div className="grid grid-cols-4 gap-2">
						{PATTERN_OPTIONS.map((option) => (
							<button
								key={option.value}
								type="button"
								onClick={() =>
									onChange({
										...data,
										patternType: option.value,
									})
								}
								className={cn(
									"flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-xs transition-colors",
									data.patternType === option.value
										? "border-primary text-primary"
										: "border-border text-foreground/70 hover:bg-muted",
								)}
							>
								<span
									className="aspect-square w-full rounded-md bg-white text-neutral-300"
									style={patternBackground(option.value)}
									aria-hidden="true"
								/>
								{option.label}
							</button>
						))}
					</div>
				</div>
			)}

			{data.wallpaperStyle === "background" && (
				<div className="flex flex-col gap-4">
					<div>
						<p className="mb-2 font-medium text-sm">
							Static backgrounds
						</p>
						<div className="grid grid-cols-3 gap-2">
							{BACKGROUND_OPTIONS.filter(
								(option) => !option.animated,
							).map((option) => (
								<button
									key={option.value}
									type="button"
									onClick={() =>
										onChange({
											...data,
											backgroundType: option.value,
										})
									}
									className={cn(
										"flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-xs transition-colors",
										data.backgroundType === option.value
											? "border-primary text-primary"
											: "border-border text-foreground/70 hover:bg-muted",
									)}
								>
									<span
										className="aspect-square w-full overflow-hidden rounded-md"
										style={{
											backgroundImage: backgroundGradient(
												option.value,
											),
										}}
										aria-hidden="true"
									/>
									{option.label}
								</button>
							))}
						</div>
					</div>

					<div>
						<p className="mb-2 flex items-center gap-1.5 font-medium text-sm">
							<ZapIcon className="size-3.5 text-primary" />
							Animated backgrounds
						</p>
						<div className="grid grid-cols-3 gap-2">
							{BACKGROUND_OPTIONS.filter(
								(option) => option.animated,
							).map((option) => (
								<button
									key={option.value}
									type="button"
									onClick={() =>
										onChange({
											...data,
											backgroundType: option.value,
										})
									}
									className={cn(
										"flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-xs transition-colors",
										data.backgroundType === option.value
											? "border-primary text-primary"
											: "border-border text-foreground/70 hover:bg-muted",
									)}
								>
									<span
										className="aspect-square w-full overflow-hidden rounded-md"
										style={{
											backgroundImage: backgroundGradient(
												option.value,
											),
										}}
										aria-hidden="true"
									/>
									{option.label}
								</button>
							))}
						</div>
						<p className="mt-2 text-foreground/50 text-xs">
							Animated backgrounds render live in the preview and
							on your public page.
						</p>
					</div>
				</div>
			)}

			{onReset && (
				<div className="flex items-center justify-between gap-3 border-t pt-4">
					<p className="text-foreground/60 text-xs">
						Back to the default look. Nothing changes on your public
						page until you save.
					</p>
					<Button
						variant="outline"
						size="sm"
						onClick={() =>
							confirm({
								title: "Reset design to default?",
								message:
									"Colours, font, layout, buttons and wallpaper go back to the defaults in the editor. Your saved page only changes when you save.",
								confirmLabel: "Reset",
								onConfirm: onReset,
							})
						}
					>
						<RotateCcwIcon className="size-3.5" />
						Reset to default
					</Button>
				</div>
			)}
		</div>
	);
}
