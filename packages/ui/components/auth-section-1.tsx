"use client";

import { GrainGradient } from "@paper-design/shaders-react";
import { useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

import { cn } from "../lib";

export interface AuthSectionOneProps {
	/** Row above the form, for a logo and a back link */
	header?: ReactNode;
	/** The sign-in content */
	children: ReactNode;
	/** Large line on the gradient panel */
	headline: ReactNode;
	/** Content under the headline, such as an avatar group */
	panelFooter?: ReactNode;
	/** Gradient colours of the side panel */
	colors?: string[];
	className?: string;
}

/** Split sign-in screen: form card on the left, animated grain gradient on the right. */
export default function AuthSectionOne({
	header,
	children,
	headline,
	panelFooter,
	colors = ["#ffffff", "#8b5cf6", "#6a14c4", "#ffffff"],
	className,
}: AuthSectionOneProps) {
	const reduceMotion = useReducedMotion();

	return (
		<main
			className={cn(
				"min-h-screen bg-background p-3 text-foreground antialiased [font-synthesis:none]",
				className,
			)}
		>
			<div className="grid min-h-[calc(100vh-1.5rem)] gap-3 lg:grid-cols-[0.94fr_1.06fr]">
				<div className="flex flex-col rounded-md border border-border bg-card p-6 sm:p-8">
					{header}
					<div className="flex flex-1 items-center justify-center py-12">
						<div className="w-full max-w-[440px]">{children}</div>
					</div>
				</div>

				{/* Decorative, so small screens go straight to the form. */}
				<div className="relative hidden overflow-hidden rounded-md bg-[#140730] p-12 text-white lg:flex xl:p-16">
					<GrainGradient
						speed={reduceMotion ? 0 : 1}
						softness={0.5}
						intensity={0.5}
						noise={0.25}
						shape="corners"
						frame={2854.5}
						colors={colors}
						colorBack="#00000000"
						style={{ position: "absolute", inset: 0 }}
						aria-hidden="true"
					/>
					<div className="relative z-10 flex max-w-[620px] flex-col justify-center gap-10">
						<p className="font-medium text-[56px] leading-[1.02] tracking-[-0.04em] drop-shadow-[0_2px_24px_rgba(20,7,48,0.55)] xl:text-[70px]">
							{headline}
						</p>
						{panelFooter}
					</div>
				</div>
			</div>
		</main>
	);
}

export { AuthSectionOne };
