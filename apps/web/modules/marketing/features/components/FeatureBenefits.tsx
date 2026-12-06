import type { FeatureDefinition } from "@marketing/features/lib/feature-config";
import { getFeatureShowcase } from "@marketing/features/lib/feature-showcase";
import { SectionHeader } from "@marketing/shared/components/Showcase";
import { SuiteCards } from "@marketing/shared/components/SuiteCards";
import { toMockRows } from "@marketing/shared/lib/mock-rows";

export function FeatureBenefits({ feature }: { feature: FeatureDefinition }) {
	const steps = getFeatureShowcase(feature.slug)?.steps ?? [];

	return (
		<section
			id="benefits"
			className="w-full scroll-mt-24 bg-background px-6 py-20 sm:px-8 sm:py-24"
		>
			<div className="mx-auto flex max-w-7xl flex-col gap-12">
				<SectionHeader
					center={false}
					eyebrow={feature.benefitsEyebrow}
					title={feature.benefitsTitle}
					intro={feature.benefitsIntro}
				/>
				<SuiteCards
					items={feature.benefits}
					rows={toMockRows(...steps.map((step) => step.visual))}
				/>
			</div>
		</section>
	);
}
