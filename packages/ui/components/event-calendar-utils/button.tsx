import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cx } from "./cx";

type Common = ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: "solid" | "ghost";
	size?: "sm" | "md";
};

export function Button({
	variant = "solid",
	size = "md",
	block,
	startIcon,
	className,
	children,
	type = "button",
	...props
}: Common & { block?: boolean; startIcon?: ReactNode }) {
	return (
		<button
			type={type}
			className={cx(
				"mors-button",
				`mors-button--${variant}`,
				`mors-button--${size}`,
				block && "mors-button--block",
				className,
			)}
			{...props}
		>
			{startIcon}
			{children}
		</button>
	);
}

export function IconButton({
	label,
	icon,
	variant = "ghost",
	size = "md",
	className,
	...props
}: Common & { label: string; icon: ReactNode }) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			className={cx(
				"mors-button",
				"mors-button--icon",
				`mors-button--${variant}`,
				`mors-button--${size}`,
				className,
			)}
			{...props}
		>
			{icon}
		</button>
	);
}
