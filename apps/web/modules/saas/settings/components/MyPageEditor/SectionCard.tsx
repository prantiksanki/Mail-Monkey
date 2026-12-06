"use client";

import { Switch } from "@repo/ui/components/switch";
import type { PropsWithChildren, ReactNode } from "react";

export function SectionCard({
	title,
	subtitle,
	enabled,
	onToggleEnabled,
	children,
}: PropsWithChildren<{
	title: string;
	subtitle?: ReactNode;
	enabled?: boolean;
	onToggleEnabled?: (enabled: boolean) => void;
}>) {
	return (
		<section className="rounded-3xl border border-border/70 bg-card shadow-[0_24px_48px_-38px_rgba(40,20,90,0.35)]">
			<div className="flex items-center gap-3 px-6 pt-5">
				<div className="flex-1">
					<h2 className="font-semibold text-[17px]">{title}</h2>
					{subtitle && (
						<p className="text-muted-foreground text-sm">
							{subtitle}
						</p>
					)}
				</div>
				{onToggleEnabled && (
					<span className="flex items-center gap-2 text-muted-foreground text-xs">
						{enabled ? "Visible on page" : "Hidden"}
						<Switch
							checked={enabled}
							onCheckedChange={onToggleEnabled}
							aria-label={`Show ${title} on your page`}
						/>
					</span>
				)}
			</div>
			<div className="px-6 pt-5 pb-6">{children}</div>
		</section>
	);
}
