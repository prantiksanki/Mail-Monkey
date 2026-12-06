"use client";

import {
	motion,
	useAnimationFrame,
	useMotionValue,
	useReducedMotion,
	useScroll,
	useSpring,
	useTransform,
	useVelocity,
	wrap,
} from "framer-motion";
import { forwardRef, useEffect, useRef } from "react";

import { cn } from "../lib";

interface TextMarqueeProps {
	children: string;
	baseVelocity: number;
	clasname?: string;
	scrollDependent?: boolean;
	delay?: number;
}

/** A line of large text that drifts sideways, faster while the page scrolls. */
const TextMarquee = forwardRef<HTMLDivElement, TextMarqueeProps>(
	(
		{
			children,
			baseVelocity = -5,
			clasname,
			scrollDependent = false,
			delay = 0,
		},
		ref,
	) => {
		const reduceMotion = useReducedMotion();
		const baseX = useMotionValue(0);
		const { scrollY } = useScroll();
		const scrollVelocity = useVelocity(scrollY);
		const smoothVelocity = useSpring(scrollVelocity, {
			damping: 50,
			stiffness: 400,
		});
		const velocityFactor = useTransform(smoothVelocity, [0, 1000], [0, 2], {
			clamp: false,
		});

		const x = useTransform(baseX, (v) => `${wrap(-20, -45, v)}%`);

		const directionFactor = useRef<number>(1);
		const hasStarted = useRef(false);
		const isHovered = useRef(false);

		useEffect(() => {
			const timer = setTimeout(() => {
				hasStarted.current = true;
			}, delay);

			return () => clearTimeout(timer);
		}, [delay]);

		useAnimationFrame((_time, delta) => {
			if (!hasStarted.current || isHovered.current || reduceMotion) {
				return;
			}

			let moveBy =
				directionFactor.current * baseVelocity * (delta / 1000);

			if (scrollDependent) {
				if (velocityFactor.get() < 0) {
					directionFactor.current = -1;
				} else if (velocityFactor.get() > 0) {
					directionFactor.current = 1;
				}
			}

			moveBy += directionFactor.current * moveBy * velocityFactor.get();

			baseX.set(baseX.get() + moveBy);
		});

		return (
			<div
				ref={ref}
				className="flex flex-nowrap overflow-hidden whitespace-nowrap"
				// The line holds still while the pointer is on it
				onPointerEnter={() => {
					isHovered.current = true;
				}}
				onPointerLeave={() => {
					isHovered.current = false;
				}}
			>
				{/* Spacing is padding on each copy, so the loop has no jump */}
				<motion.div
					className="flex flex-nowrap whitespace-nowrap"
					style={{ x }}
				>
					{[0, 1, 2, 3].map((copy) => (
						<span
							key={copy}
							aria-hidden={copy > 0}
							className={cn("block pr-10 text-[8vw]", clasname)}
						>
							{children}
						</span>
					))}
				</motion.div>
			</div>
		);
	},
);

TextMarquee.displayName = "TextMarquee";

export default TextMarquee;
