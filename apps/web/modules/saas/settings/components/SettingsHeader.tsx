"use client";

import { AsciiHeader } from "@repo/ui/components/ascii-header";
import { PageHeader } from "@saas/shared/components/PageHeader";
import { usePathname } from "next/navigation";

/** The settings title; My Page has its own, so it is left out there. */
export function SettingsHeader({
	title,
	subtitle,
}: {
	title: string;
	subtitle: string;
}) {
	return usePathname().startsWith("/app/settings/my-page") ? null : (
		// The artwork stops with the heading, so it never lies over the cards.
		<div className="-mt-4 relative isolate flow-root pt-4">
			<AsciiHeader className="h-full" />
			<PageHeader title={title} subtitle={subtitle} />
		</div>
	);
}
