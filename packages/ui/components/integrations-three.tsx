import type * as React from "react";

import { cn } from "../lib";
import { AsciiArt } from "./ascii-art";
import { Card } from "./integrations-three-utils/card";

/** Responsive grid the integration cards sit in. */
export function IntegrationGrid({
	className,
	children,
}: {
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<div
			className={cn(
				"grid gap-4 sm:grid-cols-2 xl:grid-cols-3",
				className,
			)}
		>
			{children}
		</div>
	);
}

/** A soft card: logo on top, title and description, optional footer. */
export function IntegrationCard({
	logo,
	title,
	description,
	corner,
	footer,
	art,
	className,
	children,
}: {
	logo: React.ReactNode;
	title: string;
	description?: React.ReactNode;
	/** Small content in the top right, such as a tag or a close button */
	corner?: React.ReactNode;
	footer?: React.ReactNode;
	/** Hex colour of the faint character art in the top corner */
	art?: string;
	className?: string;
	children?: React.ReactNode;
}) {
	return (
		<Card
			variant="soft"
			className={cn(
				"relative isolate flex flex-col overflow-hidden p-6",
				className,
			)}
		>
			{art && (
				<div className="-z-10 pointer-events-none absolute inset-0 opacity-15 [mask-image:linear-gradient(215deg,black,transparent_58%)]">
					<AsciiArt preset="violet" color={art} bare still />
				</div>
			)}
			<div className="flex items-start justify-between gap-3">
				{logo}
				{corner}
			</div>
			<div className="mt-5 flex-1 space-y-1.5">
				<h3 className="font-semibold text-[17px] leading-snug">
					{title}
				</h3>
				{description && (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{description}
					</p>
				)}
				{children}
			</div>
			{footer && <div className="mt-5">{footer}</div>}
		</Card>
	);
}

export default IntegrationCard;
