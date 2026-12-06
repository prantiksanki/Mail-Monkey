// Built using Hyperiux Vault: https://vault.hyperiux.com
// Adapted: fixed sizes instead of viewport units, works as a button or a link,
// and has loading and disabled states.

import { ArrowRightIcon, Loader2Icon } from "lucide-react";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";

import { cn } from "../lib";

type ArrowFillButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	/** The label; children work too */
	btnText?: string;
	/** Renders a link instead of a button */
	href?: string;
	target?: AnchorHTMLAttributes<HTMLAnchorElement>["target"];
	loading?: boolean;
};

const EASE =
	"duration-450 ease-[cubic-bezier(0.785,0.135,0.15,0.86)] motion-reduce:transition-none";

export function ArrowFillButton({
	btnText,
	children,
	href,
	target,
	loading = false,
	disabled,
	className,
	...props
}: ArrowFillButtonProps) {
	const label = children ?? btnText;
	const off = disabled || loading;
	const classes = cn(
		"group relative inline-flex h-10 w-fit items-center justify-center overflow-hidden whitespace-nowrap rounded-full border border-[#5c10ad] bg-gradient-to-b from-[#7c22d6] to-[#560fa3] pr-12 pl-5 font-medium text-[13px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_20px_-12px_rgba(86,15,163,0.9)] transition-shadow hover:shadow-[0_16px_28px_-14px_rgba(86,15,163,0.9)] outline-none focus-visible:ring-2 focus-visible:ring-[#6a14c4] focus-visible:ring-offset-2 enabled:cursor-pointer",
		off && "pointer-events-none",
		disabled &&
			!loading &&
			"border-border bg-muted bg-none px-5 text-muted-foreground shadow-none",
		className,
	);
	// Nothing sweeps across a button that cannot be pressed.
	const content =
		disabled && !loading ? (
			<span>{label}</span>
		) : (
			<>
				<span>{label}</span>
				{/* The white fill, growing out of the circle. */}
				<span
					aria-hidden="true"
					className={cn(
						"pointer-events-none absolute inset-[4px_4px_4px_calc(100%-34px)] rounded-full bg-white transition-all group-hover:inset-0 group-active:inset-0",
						EASE,
					)}
				/>
				{/* The same label in purple, revealed as the fill passes. */}
				<span
					aria-hidden="true"
					className={cn(
						"pointer-events-none absolute inset-0 flex items-center justify-center pr-7 pl-0 text-[#6a14c4] transition-all [clip-path:inset(4px_4px_4px_calc(100%-34px)_round_999px)] group-hover:[clip-path:inset(0_0_0_0_round_999px)] group-active:[clip-path:inset(0_0_0_0_round_999px)]",
						EASE,
					)}
				>
					{label}
				</span>
				<span
					aria-hidden="true"
					className="pointer-events-none absolute top-1/2 right-1 flex size-[30px] -translate-y-1/2 items-center justify-center overflow-hidden rounded-full text-[#6a14c4]"
				>
					{loading ? (
						<Loader2Icon className="size-3.5 animate-spin" />
					) : (
						<>
							<ArrowRightIcon
								className={cn(
									"-translate-x-[250%] absolute size-3.5 scale-0 transition-all group-hover:translate-x-0 group-hover:scale-100 group-active:translate-x-0 group-active:scale-100",
									EASE,
								)}
							/>
							<ArrowRightIcon
								className={cn(
									"absolute size-3.5 transition-all group-hover:translate-x-[150%] group-hover:scale-0 group-active:translate-x-[150%] group-active:scale-0",
									EASE,
								)}
							/>
						</>
					)}
				</span>
			</>
		);

	if (href && !off) {
		return (
			<a
				href={href}
				target={target}
				rel={target === "_blank" ? "noopener noreferrer" : undefined}
				className={classes}
			>
				{content}
			</a>
		);
	}
	return (
		<button type="button" {...props} disabled={off} className={classes}>
			{content}
		</button>
	);
}

export default ArrowFillButton;
