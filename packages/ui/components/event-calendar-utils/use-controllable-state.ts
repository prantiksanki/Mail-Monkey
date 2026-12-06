import { useState } from "react";

/** State that the parent may own (`value`) or leave to the component. */
export function useControllableState<T>(
	value: T | undefined,
	defaultValue: T,
	onChange?: (next: T) => void,
) {
	const [internal, setInternal] = useState(defaultValue);
	const controlled = value !== undefined;

	const set = (next: T) => {
		if (!controlled) {
			setInternal(next);
		}
		onChange?.(next);
	};

	return [controlled ? value : internal, set] as const;
}
