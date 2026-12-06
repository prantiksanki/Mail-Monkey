import { cn } from "../lib";
import { AsciiArt } from "./ascii-art";

/**
 * The violet ASCII wave, very faint, behind a page heading. The parent needs
 * `relative isolate`.
 */
export function AsciiHeader({ className }: { className?: string }) {
	return (
		<div
			className={cn(
				"-z-10 pointer-events-none absolute inset-x-0 top-0 h-40 opacity-[0.11] [mask-image:linear-gradient(black_35%,transparent)]",
				className,
			)}
		>
			<AsciiArt preset="wave" color="#6d4aff" bare />
		</div>
	);
}
