import type * as React from "react";

import { cn } from "../lib";

/* The rim: dark to silver, with two small prismatic glints, turning slowly. */
const STYLES = `
@property --ai-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes ai-rim { to { --ai-angle: 360deg; } }
.ai-mode-rim {
	background: conic-gradient(from var(--ai-angle),
		#1c1e2a 0deg, #3a3d4d 40deg, #9a9eb0 85deg, #e6e8f1 130deg,
		#f4f5f9 150deg, #ff3b30 156deg, #ffd60a 162deg, #32d3ff 170deg,
		#2b3bd6 177deg, #1c1e2a 190deg, #5d6173 235deg, #c9ccd9 285deg,
		#f4f5f9 322deg, #32d3ff 330deg, #ff3b30 336deg, #ffd60a 342deg,
		#1c1e2a 360deg);
	animation: ai-rim 3.2s linear infinite;
}
.ai-mode-button:hover .ai-mode-rim { animation-duration: 1.6s; }
@media (prefers-reduced-motion: reduce) { .ai-mode-rim { animation: none; } }
`;

/** A search lens with a sparkle, in a navy metallic gradient. */
export function AiMark({ className }: { className?: string }) {
	return (
		<svg
			viewBox="0 0 24 24"
			className={cn("size-5 shrink-0", className)}
			aria-hidden="true"
			fill="none"
		>
			<defs>
				<linearGradient
					id="ai-mark"
					gradientUnits="userSpaceOnUse"
					x1="3"
					y1="3"
					x2="21"
					y2="21"
				>
					<stop offset="0" stopColor="#5c7fa6" />
					<stop offset="0.45" stopColor="#0b1d45" />
					<stop offset="0.75" stopColor="#8fa9cc" />
					<stop offset="1" stopColor="#12306a" />
				</linearGradient>
			</defs>
			<path
				d="M12.6 4.1a7.2 7.2 0 1 0 5.6 6.9M15.9 16.4 21 21.5"
				stroke="url(#ai-mark)"
				strokeWidth="2.4"
				strokeLinecap="round"
			/>
			<path
				d="M18 1.2c.5 2.6 1.4 3.6 4 4.1-2.6.6-3.5 1.5-4 4.2-.6-2.7-1.5-3.6-4.1-4.2 2.6-.5 3.5-1.5 4.1-4.1Z"
				fill="url(#ai-mark)"
			/>
		</svg>
	);
}

/** The rim's styles, for anything else that uses the `ai-mode-rim` class. */
export function AiRimStyles() {
	return (
		<style href="ai-mode-button" precedence="default">
			{STYLES}
		</style>
	);
}

/** Pill button with a rotating metallic rim. */
export function AiModeButton({
	className,
	children,
	...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
	return (
		<>
			<AiRimStyles />
			<button
				type="button"
				className={cn(
					"ai-mode-button relative inline-flex rounded-full outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:translate-y-0 disabled:opacity-60",
					className,
				)}
				{...props}
			>
				<span className="ai-mode-rim block rounded-full p-[1.5px]">
					<span className="flex h-10 items-center gap-2 rounded-full bg-[#f7f7f7] px-6">
						<AiMark />
						<span className="whitespace-nowrap bg-gradient-to-r from-[#1f1f1f] via-[#4d4d4d] to-[#a3a3a3] bg-clip-text font-medium text-[15px] text-transparent">
							{children}
						</span>
					</span>
				</span>
			</button>
		</>
	);
}

export default AiModeButton;
