import type { FeatureDefinition } from "@marketing/features/lib/feature-config";
import { getFeatureShowcase } from "@marketing/features/lib/feature-showcase";
import { FeatureVisualCard } from "@marketing/home/components/FeatureVisualCard";
import { SectionHeader } from "@marketing/shared/components/Showcase";
import {
	InboxTable,
	SplitSection,
} from "@marketing/shared/components/SplitSection";
import { STAGE_VIDEOS } from "@marketing/shared/lib/stage-videos";

/** The feature in action: one wide panel per step. */
export function FeatureBanner({ feature }: { feature: FeatureDefinition }) {
	const showcase = getFeatureShowcase(feature.slug);
	if (!showcase) {
		return null;
	}
	const { flutes, tidal, gradient, ripple, emerald, prism } = STAGE_VIDEOS;
	const videos = [flutes, tidal, gradient, ripple, emerald, prism].filter(
		(video) => video !== showcase.video,
	);

	return (
		<section className="w-full bg-background px-6 py-16 sm:px-8 sm:py-24">
			<div className="mx-auto flex max-w-7xl flex-col gap-20 sm:gap-28">
				<SectionHeader
					eyebrow="See it in action"
					title={showcase.headline}
				/>
				{showcase.steps.map((step, index) => (
					<SplitSection
						key={step.title}
						eyebrow={feature.navLabel}
						title={step.title}
						body={step.body}
						video={videos[index % videos.length] ?? showcase.video}
						flip={index % 2 === 1}
						action={{ href: "/auth/signup", label: "Try now" }}
					>
						{step.visual.type === "inbox" ? (
							<InboxTable
								heading={step.visual.heading}
								rows={step.visual.rows}
							/>
						) : (
							<div className="mx-auto w-full max-w-lg">
								<FeatureVisualCard visual={step.visual} />
							</div>
						)}
					</SplitSection>
				))}
			</div>
		</section>
	);
}
