import { Button } from "@repo/ui";
import { AsciiArt } from "@repo/ui/components/ascii-art";
import { ArrowLeftIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { LocaleLink } from "@/modules/i18n/routing";

export default async function NotFoundPage() {
	const t = await getTranslations();

	return (
		<div className="mx-4 my-24 relative isolate flex min-h-[70vh] flex-col items-center justify-center overflow-hidden rounded-3xl bg-[#2b1a06] px-6 text-center text-white">
			<AsciiArt preset="amber" className="-z-10" />
			<div className="-z-10 absolute inset-0 bg-[radial-gradient(circle,rgba(20,12,3,0.92),rgba(20,12,3,0.2)_65%)]" />
			<h1 className="font-bold text-5xl">{t("notFound.code")}</h1>
			<p className="mt-2 text-2xl">{t("notFound.title")}</p>

			<Button asChild className="mt-4">
				<LocaleLink href="/app">
					<ArrowLeftIcon className="mr-2 size-4" />{" "}
					{t("notFound.goToHomepage")}
				</LocaleLink>
			</Button>
		</div>
	);
}
