import { type InputHTMLAttributes, useId } from "react";

export function TextField({
	label,
	size = "md",
	...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "size"> & {
	label: string;
	size?: "sm" | "md";
}) {
	const id = useId();
	return (
		<label htmlFor={id} className={`mors-field mors-field--${size}`}>
			<span className="mors-field-label">{label}</span>
			<input id={id} className="mors-field-input" {...props} />
		</label>
	);
}
