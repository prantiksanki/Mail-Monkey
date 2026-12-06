"use client";

import { ArrowRight } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib";

export interface FlowButtonProps extends ComponentProps<"button"> {
	text?: string;
	/** Shown before the text. */
	icon?: ReactNode;
	/** Stays filled, for use as one choice in a group. */
	selected?: boolean;
}

/**
 * Pill button whose fill grows from the centre on hover while one arrow slides
 * out and another slides in. Set `--flow-color` to change the fill.
 */
export function FlowButton({
	text = "Modern Button",
	icon,
	selected,
	className,
	...props
}: FlowButtonProps) {
	const arrow =
		"absolute z-[9] size-4 fill-none transition-all duration-[800ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:stroke-white";

	return (
		<button
			type="button"
			aria-pressed={selected}
			className={cn(
				"group relative flex cursor-pointer items-center gap-1 overflow-hidden rounded-[100px] border-[1.5px] px-8 py-3 font-semibold text-sm transition-all duration-[600ms] ease-[cubic-bezier(0.23,1,0.32,1)] hover:rounded-[12px] hover:border-transparent hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--flow-color,#111111)] focus-visible:outline-offset-2 active:scale-[0.95] disabled:pointer-events-none disabled:opacity-50",
				selected
					? "border-transparent bg-[var(--flow-color,#111111)] text-white"
					: "border-[#333333]/40 bg-transparent text-[#111111]",
				className,
			)}
			{...props}
		>
			{/* Arrow that slides in from the left */}
			<ArrowRight
				aria-hidden="true"
				className={cn(
					arrow,
					"left-[-25%] group-hover:left-4",
					selected ? "stroke-white" : "stroke-[#111111]",
				)}
			/>

			<span className="-translate-x-3 relative z-[1] flex items-center gap-2 whitespace-nowrap transition-all duration-[800ms] ease-out group-hover:translate-x-3">
				{icon}
				{text}
			</span>

			{/* Circle that grows to fill the button */}
			<span
				aria-hidden="true"
				className="-translate-x-1/2 -translate-y-1/2 absolute top-1/2 left-1/2 size-4 rounded-[50%] bg-[var(--flow-color,#111111)] opacity-0 transition-all duration-[800ms] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:size-[220px] group-hover:opacity-100"
			/>

			{/* Arrow that slides out to the right */}
			<ArrowRight
				aria-hidden="true"
				className={cn(
					arrow,
					"right-4 group-hover:right-[-25%]",
					selected ? "stroke-white" : "stroke-[#111111]",
				)}
			/>
		</button>
	);
}
