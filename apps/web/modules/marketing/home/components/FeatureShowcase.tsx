"use client";

import { LocaleLink } from "@i18n/routing";
import { cn } from "@repo/ui";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRightIcon } from "lucide-react";
import { Google_Sans } from "next/font/google";
import { useEffect, useRef, useState } from "react";
import { FeatureVisualCard } from "./FeatureVisualCard";
import { FEATURES, type Feature } from "./feature-showcase-data";

const sans = Google_Sans({
	weight: ["400", "500", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

/** How long each step shows before the next one. */
const STEP_SECONDS = 6;

/** Fills the line from the left edge. Kept here so it ships with the component. */
const TIMER_CSS =
	"@keyframes feature-timer { from { transform: scaleX(0); } to { transform: scaleX(1); } }";

function FeatureBlock({ feature }: { feature: Feature }) {
	const [active, setActive] = useState(0);
	const [onScreen, setOnScreen] = useState(false);
	const [hovered, setHovered] = useState(false);
	const reduceMotion = useReducedMotion();
	const blockRef = useRef<HTMLDivElement>(null);
	const videoRef = useRef<HTMLVideoElement>(null);
	const step = feature.steps[active] ?? feature.steps[0];

	useEffect(() => {
		const node = blockRef.current;
		if (!node) {
			return;
		}
		const observer = new IntersectionObserver(
			([entry]) => setOnScreen(entry?.isIntersecting ?? false),
			{ threshold: 0.25 },
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, []);

	// Only the videos in view play (and download).
	useEffect(() => {
		const video = videoRef.current;
		if (!video) {
			return;
		}
		if (onScreen && !reduceMotion) {
			video.muted = true;
			video.play().catch(() => {});
		} else {
			video.pause();
		}
	}, [onScreen, reduceMotion]);

	return (
		<div
			ref={blockRef}
			id={`feature-${feature.id}`}
			className="scroll-mt-28"
		>
			<p className="mb-3 text-[#6a14c4] text-xs uppercase tracking-[0.18em]">
				{feature.name}
			</p>
			<h3 className="mb-8 max-w-2xl font-[family-name:inherit] font-normal text-3xl text-neutral-950 leading-[1.12] tracking-[-0.02em] sm:text-[2.5rem]">
				{feature.headline}
			</h3>

			<div className="grid gap-8 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] xl:gap-12">
				<div className="relative isolate flex h-[30rem] items-center justify-center overflow-hidden rounded-2xl bg-[#1d0a3d] p-4 sm:h-[40rem] sm:p-8">
					<video
						ref={videoRef}
						src={feature.video}
						className="-z-10 absolute inset-0 size-full object-cover"
						muted
						loop
						playsInline
						preload="metadata"
						aria-hidden="true"
						tabIndex={-1}
					/>
					<AnimatePresence mode="wait" initial={false}>
						<motion.div
							key={active}
							className="w-full max-w-[36rem]"
							initial={{ opacity: 0, y: 24, scale: 0.97 }}
							animate={{ opacity: 1, y: 0, scale: 1 }}
							exit={{ opacity: 0, y: -16, scale: 0.98 }}
							transition={{
								duration: 0.35,
								ease: [0.22, 1, 0.36, 1],
							}}
						>
							{step && <FeatureVisualCard visual={step.visual} />}
						</motion.div>
					</AnimatePresence>
				</div>

				{/* biome-ignore lint/a11y/noStaticElementInteractions: hovering only pauses the timer */}
				<div className="self-start">
					<ol
						onPointerEnter={() => setHovered(true)}
						onPointerLeave={() => setHovered(false)}
					>
						{feature.steps.map((item, index) => {
							const isActive = index === active;
							return (
								<li
									key={item.title}
									className="relative border-neutral-200 border-b-2"
								>
									<button
										type="button"
										aria-expanded={isActive}
										onClick={() => setActive(index)}
										className={cn(
											"w-full py-5 text-left text-lg transition-colors",
											isActive
												? "font-medium text-neutral-950"
												: "text-neutral-500 hover:text-neutral-900",
										)}
									>
										{item.title}
									</button>
									<div
										className={cn(
											"grid transition-[grid-template-rows,opacity] duration-500",
											isActive
												? "grid-rows-[1fr] opacity-100"
												: "grid-rows-[0fr] opacity-0",
										)}
									>
										<div className="overflow-hidden">
											<p className="pb-6 text-[15px] text-neutral-600 leading-relaxed">
												{item.body}
											</p>
										</div>
									</div>

									{/* Timing line: when it fills, the next step opens */}
									{isActive && (
										<span
											className="-bottom-0.5 absolute left-0 h-0.5 w-full origin-left bg-[#6a14c4]"
											style={
												reduceMotion
													? undefined
													: {
															animation: `feature-timer ${STEP_SECONDS}s linear forwards`,
															animationPlayState:
																onScreen &&
																!hovered
																	? "running"
																	: "paused",
														}
											}
											onAnimationEnd={() =>
												setActive(
													(index + 1) %
														feature.steps.length,
												)
											}
										/>
									)}
								</li>
							);
						})}
					</ol>
					{feature.href && (
						<LocaleLink
							href={feature.href}
							className="mt-6 inline-flex items-center gap-2 font-medium text-[#6a14c4] text-[15px]"
						>
							Learn more
							<ArrowRightIcon className="size-4" />
						</LocaleLink>
					)}
				</div>
			</div>
		</div>
	);
}

export function FeatureShowcase() {
	const [current, setCurrent] = useState(FEATURES[0]?.id);

	// Highlight the last feature whose top has passed the middle of the screen.
	useEffect(() => {
		let frame = 0;
		const update = () => {
			frame = 0;
			let next = FEATURES[0]?.id;
			for (const feature of FEATURES) {
				const node = document.getElementById(`feature-${feature.id}`);
				if (
					node &&
					node.getBoundingClientRect().top <=
						window.innerHeight * 0.55
				) {
					next = feature.id;
				}
			}
			setCurrent(next);
		};
		const onScroll = () => {
			if (!frame) {
				frame = requestAnimationFrame(update);
			}
		};
		update();
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onScroll);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onScroll);
		};
	}, []);

	return (
		<section
			id="features"
			aria-label="Features"
			className={`${sans.className} w-full border-neutral-200/70 border-t bg-white px-4 py-20 sm:px-6 sm:py-28`}
		>
			<style href="feature-timer" precedence="default">
				{TIMER_CSS}
			</style>
			<div className="mx-auto grid max-w-[88rem] gap-10 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-16">
				<nav aria-label="Feature list" className="hidden lg:block">
					<ul className="sticky top-32 space-y-1">
						{FEATURES.map((feature) => {
							const isCurrent = feature.id === current;
							return (
								<li key={feature.id}>
									<button
										type="button"
										aria-current={isCurrent}
										onClick={() =>
											document
												.getElementById(
													`feature-${feature.id}`,
												)
												?.scrollIntoView({
													behavior: "smooth",
												})
										}
										className={cn(
											"flex items-center gap-3 py-2 text-left text-[14px] transition-colors",
											isCurrent
												? "font-medium text-neutral-950"
												: "text-neutral-400 hover:text-neutral-700",
										)}
									>
										<span
											className={cn(
												"size-1.5 rounded-full transition-all",
												isCurrent
													? "scale-125 bg-[#6a14c4]"
													: "bg-neutral-300",
											)}
										/>
										{feature.name}
									</button>
								</li>
							);
						})}
					</ul>
				</nav>

				<div className="space-y-28">
					{FEATURES.map((feature) => (
						<FeatureBlock key={feature.id} feature={feature} />
					))}
				</div>
			</div>
		</section>
	);
}
