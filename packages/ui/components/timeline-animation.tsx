"use client";

import { motion, useInView, type Variants } from "framer-motion";
import type { ReactNode, RefObject } from "react";

interface TimelineContentProps {
	children: ReactNode;
	/** Position in the reveal order; passed to the variants as `custom`. */
	animationNum: number;
	customVariants: Variants;
	/** Reveal starts when this element comes into view. */
	timelineRef: RefObject<HTMLElement | null>;
	className?: string;
}

/** Reveals its content in turn once the surrounding block is on screen. */
export function TimelineContent({
	children,
	animationNum,
	customVariants,
	timelineRef,
	className,
}: TimelineContentProps) {
	const inView = useInView(timelineRef, { once: true, amount: 0.15 });

	return (
		<motion.div
			className={className}
			custom={animationNum}
			variants={customVariants}
			initial="hidden"
			animate={inView ? "visible" : "hidden"}
		>
			{children}
		</motion.div>
	);
}
