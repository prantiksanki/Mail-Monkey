import { cn } from "@repo/ui";
import { UserIcon } from "lucide-react";

const PALETTE = [
	"bg-sky-600",
	"bg-emerald-600",
	"bg-violet-600",
	"bg-amber-600",
	"bg-rose-600",
	"bg-teal-600",
	"bg-indigo-600",
	"bg-orange-600",
];

function colorFor(seed: string): string {
	let hash = 0;
	for (let i = 0; i < seed.length; i++) {
		hash = (hash * 31 + seed.charCodeAt(i)) | 0;
	}
	return PALETTE[Math.abs(hash) % PALETTE.length] ?? PALETTE[0];
}

function initials(name: string): string {
	const words = name
		.trim()
		.split(/[\s@._-]+/)
		.filter(Boolean);
	return (
		words
			.slice(0, 2)
			.map((w) => w[0]?.toUpperCase() ?? "")
			.join("") || "?"
	);
}

/**
 * Initials avatar for an organization or person. Colors are derived from the
 * name so each conversation keeps a stable color. (No remote logo lookups —
 * that would leak who the user corresponds with to a third party.)
 */
export function OrgAvatar({
	name,
	kind,
	size = "md",
	className,
}: {
	name: string;
	kind?: string;
	size?: "sm" | "md" | "lg";
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
				colorFor(name),
				size === "sm" && "size-8 text-xs",
				size === "md" && "size-11 text-sm",
				size === "lg" && "size-14 text-base",
				className,
			)}
		>
			{kind === "person" && !name ? (
				<UserIcon className="size-1/2" />
			) : (
				initials(name)
			)}
		</span>
	);
}
