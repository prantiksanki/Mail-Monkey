import type { FeatureDefinition } from "@marketing/features/lib/feature-config";
import { getFeatureShowcase } from "@marketing/features/lib/feature-showcase";
import { FeatureVisualCard } from "@marketing/home/components/FeatureVisualCard";
import { Eyebrow } from "@marketing/shared/components/Showcase";
import { VideoStage } from "@marketing/shared/components/VideoStage";
import { ArrowRightIcon, CheckCircleIcon } from "lucide-react";
import NextLink from "next/link";

import { config } from "@/config";

export function FeatureHero({ feature }: { feature: FeatureDefinition }) {
	const showcase = getFeatureShowcase(feature.slug);
	const visual = showcase?.steps[0]?.visual;

	return (
		<section className="w-full bg-background px-6 pt-28 pb-16 sm:px-8 sm:pt-36 sm:pb-24">
			<div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
				<div className="flex flex-col items-start">
					<Eyebrow>{feature.eyebrow}</Eyebrow>

					<h1 className="mt-4 font-medium text-[44px] text-foreground leading-[1.04] tracking-[-0.03em] sm:text-[58px] lg:text-[66px]">
						{feature.title}
					</h1>

					<p className="mt-6 text-[20px] text-foreground leading-snug">
						{feature.subtitle}
					</p>
					<p className="mt-3 max-w-md text-[16px] text-muted-foreground leading-relaxed">
						{feature.description}
					</p>

					<ul className="mt-6 space-y-2.5">
						{feature.checklist.map((item) => (
							<li
								key={item}
								className="flex items-center gap-2.5 text-[15px] text-foreground"
							>
								<CheckCircleIcon className="size-4 shrink-0 text-[#6a14c4]" />
								{item}
							</li>
						))}
					</ul>

					<div className="mt-8 flex flex-wrap items-center gap-5">
						<NextLink
							href="/auth/signup"
							prefetch
							className="rounded-xl bg-neutral-950 px-6 py-3.5 font-medium text-[15px] text-white transition-colors hover:bg-neutral-800"
						>
							Try now
						</NextLink>
						{feature.docsCta && config.docsLink && (
							<a
								href={`${config.docsLink}/mcp`}
								target="_blank"
								rel="noreferrer"
								className="inline-flex items-center gap-1.5 font-medium text-[#6a14c4] text-[15px] hover:underline"
							>
								{feature.docsCta.label}
								<ArrowRightIcon className="size-4" />
							</a>
						)}
					</div>
				</div>

				{showcase && visual && (
					<VideoStage
						video={showcase.video}
						className="min-h-[460px] lg:min-h-[560px]"
					>
						<div className="mx-auto w-full max-w-md">
							<FeatureVisualCard visual={visual} />
						</div>
					</VideoStage>
				)}
			</div>
		</section>
	);
}
