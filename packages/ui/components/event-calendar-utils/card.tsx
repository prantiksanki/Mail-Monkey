import type { HTMLAttributes } from "react";

import { cx } from "./cx";

export function Card({
	elevation = "flat",
	padding = "md",
	className,
	...props
}: HTMLAttributes<HTMLDivElement> & {
	elevation?: "flat" | "raised";
	padding?: "sm" | "md";
}) {
	return (
		<div
			className={cx(
				"mors-card",
				`mors-card--${elevation}`,
				`mors-card--${padding}`,
				className,
			)}
			{...props}
		/>
	);
}
