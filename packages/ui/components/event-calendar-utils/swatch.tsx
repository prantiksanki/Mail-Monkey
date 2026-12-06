import { cx } from "./cx";
import type { Tone } from "./types";

type SwatchTone = Extract<Tone, string>;

const TONES: SwatchTone[] = [
	"accent",
	"success",
	"warning",
	"danger",
	"info",
	"neutral",
];

export function Swatch({
	tone,
	size = "md",
}: {
	tone: SwatchTone;
	size?: "sm" | "md";
}) {
	return (
		<span
			aria-hidden="true"
			className={cx(
				"mors-swatch",
				`mors-swatch--${tone}`,
				`mors-swatch--${size}`,
			)}
		/>
	);
}

export function SwatchGroup({
	label,
	size = "md",
	block = true,
	value,
	onChange,
}: {
	label: string;
	size?: "sm" | "md";
	block?: boolean;
	value: SwatchTone;
	onChange: (tone: SwatchTone) => void;
}) {
	return (
		<fieldset
			className={cx("mors-swatches", block && "mors-swatches--block")}
		>
			<legend className="mors-field-label">{label}</legend>
			{TONES.map((tone) => (
				<button
					key={tone}
					type="button"
					aria-label={tone}
					aria-pressed={value === tone}
					className="mors-swatch-button"
					onClick={() => onChange(tone)}
				>
					<Swatch tone={tone} size={size} />
				</button>
			))}
		</fieldset>
	);
}
