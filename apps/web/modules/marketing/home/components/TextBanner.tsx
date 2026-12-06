"use client";

import TextMarquee from "@repo/ui/components/text-marque";
import { Google_Sans } from "next/font/google";

const sans = Google_Sans({
	weight: ["400", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

const lineStyle = "font-bold tracking-[-0.04em] leading-[1.08]";

export function TextBanner() {
	return (
		<section
			className={`${sans.className} w-full overflow-hidden border-neutral-200/70 border-t bg-white py-16 sm:py-24`}
		>
			<TextMarquee
				delay={500}
				baseVelocity={-1.2}
				clasname={`${lineStyle} text-neutral-950`}
			>
				Stop sorting. Start replying. •
			</TextMarquee>
			<TextMarquee
				delay={500}
				baseVelocity={1.2}
				clasname={`${lineStyle} text-[#6a14c4]`}
			>
				Nothing important gets buried. •
			</TextMarquee>
		</section>
	);
}
