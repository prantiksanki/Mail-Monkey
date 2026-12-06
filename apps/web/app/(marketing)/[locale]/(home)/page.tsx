import { FaqSection } from "@marketing/home/components/FaqSection";
import { FeatureShowcase } from "@marketing/home/components/FeatureShowcase";
import { Hero } from "@marketing/home/components/Hero";
import { JsonLd } from "@marketing/home/components/JsonLd";
import { PreviewWalls } from "@marketing/home/components/PreviewWalls";
import { SpeakYourMind } from "@marketing/home/components/SpeakYourMind";
import { Testimonial } from "@marketing/home/components/Testimonial";
import { TextBanner } from "@marketing/home/components/TextBanner";
import { VideoCtaBanner } from "@marketing/home/components/VideoCtaBanner";
import { getBaseUrl } from "@repo/utils";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";

export const revalidate = 3600;

export function generateMetadata(): Metadata {
	const baseUrl = getBaseUrl();
	const title = "AI Email Assistant for Gmail, Outlook & Zoho";
	const socialTitle =
		"AI Email Assistant for Gmail, Outlook & Zoho | Mail Monkey";
	const description =
		"Mail Monkey sorts and labels your email with AI so nothing important gets missed. Works inside Gmail, Outlook and Zoho Mail. Free plan to start.";

	return {
		title,
		description,
		alternates: { canonical: baseUrl, languages: { en: baseUrl } },
		openGraph: {
			title: socialTitle,
			description,
			url: baseUrl,
			siteName: "Mail Monkey",
			type: "website",
			images: [`${baseUrl}/opengraph-image`],
		},
		twitter: {
			card: "summary_large_image",
			title: socialTitle,
			description,
			images: [`${baseUrl}/opengraph-image`],
		},
	};
}

export default async function Home({
	params,
}: {
	params: Promise<{ locale: string }>;
}) {
	const { locale } = await params;
	setRequestLocale(locale);

	return (
		<>
			<JsonLd />
			<Hero />
			<SpeakYourMind />
			<PreviewWalls />
			<TextBanner />
			<FeatureShowcase />
			<Testimonial />
			<FaqSection />
			<VideoCtaBanner />
		</>
	);
}
