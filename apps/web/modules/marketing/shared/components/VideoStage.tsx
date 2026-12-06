"use client";

import { cn } from "@repo/ui";
import { useReducedMotion } from "framer-motion";
import { type ReactNode, useEffect, useRef } from "react";

/** A looping video panel that content (usually a white card) sits on. */
export function VideoStage({
	video,
	className,
	children,
}: {
	video: string;
	className?: string;
	children?: ReactNode;
}) {
	const videoRef = useRef<HTMLVideoElement>(null);
	const reduceMotion = useReducedMotion();

	// Plays only while on screen, and not at all for reduced motion.
	useEffect(() => {
		const element = videoRef.current;
		if (!element || reduceMotion) {
			element?.pause();
			return;
		}
		const observer = new IntersectionObserver(([entry]) => {
			if (entry?.isIntersecting) {
				element.muted = true;
				element.play().catch(() => {});
			} else {
				element.pause();
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [reduceMotion]);

	return (
		<div
			className={cn(
				"relative isolate flex flex-col justify-center overflow-hidden rounded-3xl bg-[#1a0b3b] p-4 sm:p-10",
				className,
			)}
		>
			<video
				ref={videoRef}
				src={video}
				className="-z-10 absolute inset-0 size-full object-cover"
				muted
				loop
				playsInline
				preload="metadata"
				aria-hidden="true"
				tabIndex={-1}
			/>
			{children}
		</div>
	);
}
