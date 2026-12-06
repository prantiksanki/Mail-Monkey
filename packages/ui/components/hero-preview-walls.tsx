"use client";

import { motion, useReducedMotion } from "framer-motion";
import { type ReactNode, useEffect, useState } from "react";

export type PreviewCard = {
	id: number;
	name: string;
	designation: string;
	content: ReactNode;
	image: string;
};

interface CardSlideProps {
	items: PreviewCard[];
	offset?: number;
	scaleFactor?: number;
	intervalDuration?: number;
}

/** A stack of cards that rotates, bringing the back card to the front. */
export function CardSlide({
	items,
	offset = 22,
	scaleFactor = 0.06,
	intervalDuration = 3000,
}: CardSlideProps) {
	const [cards, setCards] = useState(items);
	const reduceMotion = useReducedMotion();

	useEffect(() => {
		if (reduceMotion) {
			return;
		}
		const interval = setInterval(() => {
			setCards((previous) => [
				...previous.slice(-1),
				...previous.slice(0, -1),
			]);
		}, intervalDuration);
		return () => clearInterval(interval);
	}, [intervalDuration, reduceMotion]);

	return (
		<div
			className="relative flex h-[36rem] w-full max-w-[26rem] justify-center sm:h-[40rem] sm:max-w-[42rem]"
			style={{ marginTop: cards.length * offset }}
		>
			{cards.map((card, index) => (
				<motion.div
					key={card.id}
					className="absolute flex size-full flex-col justify-between overflow-hidden rounded-2xl border border-neutral-200 bg-white p-5 text-left shadow-xl sm:p-8"
					style={{ transformOrigin: "top center" }}
					initial={false}
					animate={{
						top: index * -offset,
						scale: 1 - index * scaleFactor,
						zIndex: cards.length - index,
					}}
					transition={{
						type: "spring",
						stiffness: 120,
						damping: 18,
					}}
				>
					<div className="flex min-h-0 flex-1 flex-col gap-3 sm:gap-4">
						<div className="font-medium text-neutral-900 text-xl tracking-[-0.01em] sm:text-2xl">
							{card.name}
						</div>
						<div className="text-neutral-600 text-sm leading-relaxed sm:text-base">
							{card.content}
						</div>
						<img
							src={card.image}
							alt=""
							loading="lazy"
							className="min-h-44 w-full flex-1 rounded-lg border border-neutral-200 bg-[#f4f8ff] object-contain shadow-md"
						/>
					</div>

					<div className="mt-4 border-neutral-200 border-t pt-3">
						<p className="font-medium text-neutral-700 text-sm sm:text-base">
							{card.designation}
						</p>
					</div>
				</motion.div>
			))}
		</div>
	);
}

interface HeroPreviewWallsProps {
	badge: string;
	title: string;
	description: string;
	/** Buttons or links shown under the description */
	actions?: ReactNode;
	backgroundImage: string;
	backgroundAlt: string;
	cards: PreviewCard[];
	className?: string;
}

export function HeroPreviewWalls({
	badge,
	title,
	description,
	actions,
	backgroundImage,
	backgroundAlt,
	cards,
	className = "",
}: HeroPreviewWallsProps) {
	return (
		<section
			className={`relative w-full overflow-hidden border-neutral-200/70 border-t bg-white py-16 text-black sm:py-20 md:py-24 ${className}`}
		>
			<div className="mx-auto max-w-5xl px-4 text-left sm:px-6">
				<div className="mb-3 text-[#6a14c4] text-xs uppercase tracking-[0.18em] sm:text-sm">
					{badge}
				</div>

				<h2 className="mb-5 max-w-4xl font-[family-name:inherit] font-normal text-3xl leading-[1.12] tracking-[-0.02em] sm:text-5xl">
					{title}
				</h2>

				<p className="mb-10 max-w-2xl text-base text-neutral-600 sm:text-lg md:mb-14">
					{description}
				</p>

				{actions && (
					<div className="mb-10 flex flex-col gap-3 sm:flex-row sm:gap-4 md:mb-20">
						{actions}
					</div>
				)}
			</div>

			{/* Wide screens lay the cards over the picture; small ones stack them below */}
			<div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 sm:px-6">
				<img
					src={backgroundImage}
					alt={backgroundAlt}
					loading="lazy"
					className="w-full rounded-2xl border-4 border-neutral-200 object-cover shadow-xl md:min-h-[48rem] md:border-8"
				/>

				<div className="mt-6 flex w-full justify-center md:absolute md:bottom-8 md:left-0 md:mt-0">
					<CardSlide items={cards} />
				</div>
			</div>
		</section>
	);
}
