"use client";

import { MetallicButton } from "@repo/ui/components/metallic-button";
import { useReducedMotion } from "framer-motion";
import Image from "next/image";
import { useEffect, useRef } from "react";

import { AnimatedGroup } from "./AnimatedGroup";
import { ThinkRotator } from "./ThinkRotator";

// Mirrors the connectors on the in-app integrations screen.
const CONNECTORS = [
	{ name: "Gmail", icon: "/images/gmail-logo.png" },
	{ name: "Outlook", icon: "/images/outlook-logo.png" },
	{ name: "Telegram", icon: "/images/telegram-logo.svg" },
	{ name: "WhatsApp", icon: "/images/whatsapp-logo.svg" },
	{ name: "Google Meet", icon: "/images/googlemeet-logo.svg" },
	{ name: "Zoom", icon: "/images/zoom-mark.svg" },
	{ name: "Slack", icon: "/images/slack-logo.svg", comingSoon: true },
	{ name: "Zoho Meeting", icon: "/images/zoho-logo.svg", comingSoon: true },
];

export function Hero() {
	const videoRef = useRef<HTMLVideoElement>(null);
	const shouldReduceMotion = useReducedMotion();

	// Started from here rather than with `autoPlay`, so that visitors who prefer
	// reduced motion get a still frame.
	useEffect(() => {
		const video = videoRef.current;
		if (!video) {
			return;
		}
		if (shouldReduceMotion) {
			video.pause();
			return;
		}
		video.muted = true;
		// A blocked autoplay leaves the first frame showing, which is fine.
		video.play().catch(() => {});
	}, [shouldReduceMotion]);

	return (
		<div className="font-[family-name:var(--font-bricolage),sans-serif]">
			<section className="flex w-full flex-col bg-white px-4 pt-20 sm:px-6 lg:min-h-[clamp(42rem,100svh,56rem)]">
				<div className="mx-auto grid w-full max-w-[max(82rem,min(80vw,120rem))] flex-1 border-slate-200/70 border-x border-b lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[1fr_auto]">
					{/* Heading and call to action */}
					<div className="@container flex min-w-0 flex-col justify-center px-6 py-12 sm:py-16 sm:px-10 lg:border-slate-200/70 lg:border-r">
						<AnimatedGroup staggerChildren={0.12} delayChildren={0}>
							<h1 className="font-[family-name:var(--font-bricolage)] font-extrabold text-[clamp(28px,11cqw,56px)] text-slate-950 leading-[1.05] tracking-[-0.02em] @lg:text-[min(96px,9.2cqw)]">
								<ThinkRotator />
								<span className="block">
									Think Mail Monkey.
								</span>
							</h1>

							<div className="mt-10 flex">
								<MetallicButton
									href="/auth/signup"
									label="Try now"
								/>
							</div>
						</AnimatedGroup>
					</div>

					{/* Supporting copy */}
					<div className="flex items-end px-6 pb-12 sm:px-10 lg:pb-24">
						<p className="max-w-[22rem] text-[18px] text-slate-600 leading-[1.6] min-[1800px]:max-w-[28rem] min-[1800px]:text-[22px]">
							Brand deals, investor replies, client requests.
							Nothing waits in your inbox. Mail Monkey finds it,
							sorts it, and acts on it.
						</p>
					</div>

					{/* Video strip */}
					<div className="relative h-32 overflow-hidden border-slate-200/70 border-t sm:h-40 lg:border-r">
						<video
							ref={videoRef}
							src="/images/hero/fluted-gradient.mp4"
							className="absolute inset-0 size-full object-cover"
							muted
							loop
							playsInline
							preload="auto"
							aria-hidden="true"
							tabIndex={-1}
						/>
					</div>

					{/* Connectors, scrolling left to right without a break */}
					<div className="flex min-w-0 flex-col justify-center gap-5 border-slate-200/70 border-t py-6">
						<p className="px-4 text-center font-semibold text-[12px] text-slate-500 uppercase tracking-wide">
							Works with the tools you use
						</p>
						<div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
							<div className="flex w-max animate-[connector-marquee_28s_linear_infinite] hover:[animation-play-state:paused] motion-reduce:animate-none">
								{/* Two identical lists, so the loop has no visible seam */}
								{[false, true].map((isCopy) => (
									<ul
										key={String(isCopy)}
										aria-label={
											isCopy ? undefined : "Connectors"
										}
										aria-hidden={isCopy}
										className="flex shrink-0 items-center gap-10 pr-10"
									>
										{CONNECTORS.map((connector) => (
											<li
												key={connector.name}
												className="flex items-center gap-2.5 whitespace-nowrap"
											>
												<Image
													src={connector.icon}
													alt=""
													width={28}
													height={28}
													className={`size-7 object-contain ${connector.comingSoon ? "opacity-50 grayscale" : ""}`}
												/>
												<span className="font-semibold text-[14px] text-slate-800">
													{connector.name}
												</span>
												{connector.comingSoon && (
													<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
														Soon
													</span>
												)}
											</li>
										))}
									</ul>
								))}
							</div>
						</div>
					</div>
				</div>
			</section>
		</div>
	);
}
