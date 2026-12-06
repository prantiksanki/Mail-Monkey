import { cn } from "../../lib";

export const cx = cn;

/** Identity helper that keeps a style map grouped and typed. */
export function sortCx<T>(styles: T): T {
	return styles;
}
