"use client";

import { useReducedMotion } from "framer-motion";
import { Google_Sans } from "next/font/google";
import NextLink from "next/link";
import { useEffect, useRef } from "react";

const sans = Google_Sans({
	weight: ["400", "500"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

/** Closing banner over a looping video, shown just above the footer. */
export function VideoCtaBanner() {
	const videoRef = useRef<HTMLVideoElement>(null);
	const reduceMotion = useReducedMotion();

	// Plays only while on screen, and not at all for reduced motion.
	useEffect(() => {
		const video = videoRef.current;
		if (!video || reduceMotion) {
			video?.pause();
			return;
		}
		const observer = new IntersectionObserver(([entry]) => {
			if (entry?.isIntersecting) {
				video.muted = true;
				video.play().catch(() => {});
			} else {
				video.pause();
			}
		});
		observer.observe(video);
		return () => observer.disconnect();
	}, [reduceMotion]);

	return (
		<section
			className={`${sans.className} relative isolate w-full overflow-hidden bg-[#0d0b26] px-6 py-16 text-white sm:py-24`}
		>
			<video
				ref={videoRef}
				src="/images/cta/aurora-silk.mp4"
				className="-z-20 absolute inset-0 size-full object-cover"
				muted
				loop
				playsInline
				preload="metadata"
				aria-hidden="true"
				tabIndex={-1}
			/>
			<div className="-z-10 absolute inset-0 bg-black/25" />

			<div className="mx-auto flex max-w-6xl flex-col items-center gap-8 text-center md:flex-row md:justify-between md:text-left">
				<h2 className="font-[family-name:inherit] font-normal text-3xl leading-[1.12] tracking-[-0.02em] sm:text-5xl">
					Make your inbox the easiest part of your day
				</h2>
				<NextLink
					href="/auth/signup"
					prefetch
					className="shrink-0 rounded-xl border border-white/70 px-6 py-3.5 font-medium text-base text-white transition-colors hover:bg-white hover:text-neutral-950"
				>
					Try now
				</NextLink>
			</div>
		</section>
	);
}
