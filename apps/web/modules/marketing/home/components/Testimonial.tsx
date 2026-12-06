"use client";

import { cn } from "@repo/ui";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@repo/ui/components/avatar";
import { TimelineContent } from "@repo/ui/components/timeline-animation";
import { ArrowRightIcon, StarIcon } from "lucide-react";
import { Google_Sans } from "next/font/google";
import Image from "next/image";
import { type ReactNode, useRef } from "react";

import { TestimonialAnalytics } from "./TestimonialAnalytics";

import { type TestimonialItem, testimonials } from "./testimonial-data";

const sans = Google_Sans({
	weight: ["400", "500", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

const chips = [
	"AI prioritization",
	"Auto-labeling",
	"AI drafts",
	"Gmail + Outlook + Zoho + Custom Email",
	"Voice dictation",
];

const mailLogos = [
	{ name: "Gmail", icon: "/images/gmail-logo.png" },
	{ name: "Outlook", icon: "/images/outlook-logo.png" },
	{ name: "Zoho", icon: "/images/zoho-logo.svg" },
];

const revealVariants = {
	hidden: { filter: "blur(10px)", y: -20, opacity: 0 },
	visible: (index: number) => ({
		y: 0,
		opacity: 1,
		filter: "blur(0px)",
		transition: { delay: index * 0.15, duration: 0.5 },
	}),
};

const card =
	"relative flex flex-col justify-between overflow-hidden rounded-lg border border-neutral-200 p-6";

function Stars() {
	return (
		<span role="img" aria-label="5 out of 5 stars" className="flex gap-0.5">
			{[0, 1, 2, 3, 4].map((star) => (
				<StarIcon
					key={star}
					className="size-4 fill-amber-400 text-amber-400"
				/>
			))}
		</span>
	);
}

/** One real review, as a light card or a dark one. */
function ReviewCard({ item, dark }: { item: TestimonialItem; dark?: boolean }) {
	return (
		<article
			className={cn(
				card,
				"h-full",
				dark
					? "min-h-[19rem] bg-[#111111] text-white"
					: "bg-white text-neutral-900",
			)}
		>
			{!dark && (
				<div
					aria-hidden="true"
					className="absolute inset-0 bg-[linear-gradient(to_right,#4f4f4f2e_1px,transparent_1px),linear-gradient(to_bottom,#4f4f4f2e_1px,transparent_1px)] bg-[size:50px_56px] [mask-image:radial-gradient(ellipse_80%_50%_at_50%_0%,#000_70%,transparent_110%)]"
				/>
			)}
			<div className="relative flex items-center justify-between">
				<Stars />
				<span className="text-[11px] uppercase tracking-[0.16em] opacity-70">
					{item.platform}
				</span>
			</div>

			<div className="relative mt-auto pt-10">
				<p className="mb-3 font-medium text-xl leading-snug tracking-[-0.01em]">
					"{item.highlight}"
				</p>
				<p
					className={cn(
						"text-[15px] leading-relaxed",
						dark ? "text-white/85" : "text-neutral-600",
					)}
				>
					{item.quote}
				</p>

				<div className="flex items-end justify-between gap-3 pt-6">
					<div>
						<p className="font-medium text-lg">{item.name}</p>
						<a
							href={item.reviewUrl}
							target="_blank"
							rel="noopener noreferrer"
							data-testimonial-action="full-review"
							data-testimonial-reviewer={item.reviewer}
							className="text-sm underline underline-offset-4 opacity-80 hover:opacity-100"
						>
							Full review
						</a>
					</div>
					<Avatar className="size-14 shrink-0 rounded-xl">
						{item.avatarUrl && (
							<AvatarImage
								src={item.avatarUrl}
								alt={item.name}
								className="object-cover"
							/>
						)}
						<AvatarFallback className="rounded-xl bg-[#efe3fb] font-medium text-[#6a14c4]">
							{item.initials}
						</AvatarFallback>
					</Avatar>
				</div>
			</div>
		</article>
	);
}

export function Testimonial() {
	const ref = useRef<HTMLDivElement>(null);
	const [anish, james, tushar] = testimonials;

	const reveal = (index: number, className: string, content: ReactNode) => (
		<TimelineContent
			animationNum={index}
			customVariants={revealVariants}
			timelineRef={ref}
			className={className}
		>
			{content}
		</TimelineContent>
	);

	return (
		<section
			className={`${sans.className} w-full border-neutral-200/70 border-t bg-white px-4 py-20 text-neutral-950 sm:px-6 sm:py-24`}
		>
			<div className="mx-auto max-w-3xl text-center">
				<p className="mb-3 text-[#6a14c4] text-xs uppercase tracking-[0.18em]">
					From our users
				</p>
				<h2 className="font-[family-name:inherit] font-normal text-3xl leading-[1.12] tracking-[-0.02em] sm:text-5xl">
					What early users are saying.
				</h2>
				<p className="mt-4 text-lg text-neutral-500">
					Early feedback on how Mail Monkey fits into the daily inbox.
				</p>
			</div>

			<TestimonialAnalytics>
				<div
					ref={ref}
					className="mx-auto mt-12 grid max-w-6xl gap-2 text-left lg:grid-cols-3"
				>
					<div className="flex flex-col gap-2">
						{anish &&
							reveal(0, "flex-1", <ReviewCard item={anish} />)}
						{james &&
							reveal(1, "", <ReviewCard item={james} dark />)}
					</div>

					<div className="flex flex-col gap-2">
						{reveal(
							2,
							"flex-1",
							<div
								className={cn(
									card,
									"h-full bg-[#111111] text-white",
								)}
							>
								<Stars />
								<div className="pt-10">
									<p className="text-6xl tracking-[-0.03em]">
										5.0
										<span className="text-2xl text-white/60">
											{" "}
											/ 5
										</span>
									</p>
									<p className="mt-2 text-white/70">
										Early user feedback
									</p>
								</div>
							</div>,
						)}
						{reveal(
							3,
							"flex-1",
							<div
								className={cn(
									card,
									"h-full bg-[#6a14c4] text-white",
								)}
							>
								<p className="text-lg">What Mail Monkey does</p>
								<ul className="flex flex-wrap gap-2 pt-8">
									{chips.map((chip) => (
										<li
											key={chip}
											className="rounded-full border border-white/30 px-3 py-1.5 text-sm"
										>
											{chip}
										</li>
									))}
								</ul>
							</div>,
						)}
						{reveal(
							4,
							"flex-1",
							<div
								className={cn(
									card,
									"h-full bg-[#111111] text-white",
								)}
							>
								<p className="text-lg">Works with your mail</p>
								<ul className="flex gap-3 pt-8">
									{mailLogos.map((logo) => (
										<li
											key={logo.name}
											className="flex size-14 items-center justify-center rounded-xl bg-white"
										>
											<Image
												src={logo.icon}
												alt={logo.name}
												width={32}
												height={32}
												className="size-8 object-contain"
											/>
										</li>
									))}
								</ul>
							</div>,
						)}
					</div>

					<div className="flex flex-col gap-2">
						{tushar &&
							reveal(
								5,
								"flex-1",
								<ReviewCard item={tushar} dark />,
							)}
						{reveal(
							6,
							"",
							<a
								href="/contact"
								data-testimonial-action="leave-review"
								className={cn(
									card,
									"group min-h-[14rem] bg-white",
								)}
							>
								<div>
									<p className="font-medium text-xl">
										Using Mail Monkey?
									</p>
									<p className="mt-2 text-[15px] text-neutral-600 leading-relaxed">
										Tell us what's working and what's not.
										Your review shapes what we build next.
									</p>
								</div>
								<span className="mt-8 inline-flex items-center gap-2 self-start rounded-full bg-neutral-950 px-5 py-3 font-medium text-sm text-white">
									Share your feedback
									<ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-1" />
								</span>
							</a>,
						)}
					</div>
				</div>
			</TestimonialAnalytics>
		</section>
	);
}
