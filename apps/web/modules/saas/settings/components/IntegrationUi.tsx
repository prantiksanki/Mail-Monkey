import { cn } from "@repo/ui";
import { AsciiArt } from "@repo/ui/components/ascii-art";
import { CheckIcon } from "lucide-react";
import Image from "next/image";
import type { PropsWithChildren, ReactNode } from "react";

/** Quieter pill buttons, used with the ghost variant. */
export const SOFT_BUTTON =
	"h-10 rounded-full border border-border bg-card px-4 text-[13px] text-foreground hover:bg-muted";

/** A brand logo on a white tile, so it keeps its colours in any theme. */
export function LogoTile({
	src,
	className,
}: {
	src: string;
	className?: string;
}) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"flex size-14 shrink-0 items-center justify-center rounded-2xl border border-black/[0.06] bg-white shadow-[0_14px_26px_-16px_rgba(20,10,50,0.45)]",
				className,
			)}
		>
			<Image
				src={src}
				alt=""
				width={32}
				height={32}
				className="size-8 object-contain"
			/>
		</span>
	);
}

export type StatusTone = "on" | "off" | "soon";

const TONES: Record<StatusTone, { pill: string; dot: string }> = {
	on: {
		pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
		dot: "bg-emerald-500",
	},
	off: { pill: "bg-muted text-muted-foreground", dot: "bg-foreground/30" },
	soon: {
		pill: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
		dot: "bg-amber-500",
	},
};

export function StatusPill({
	tone,
	children,
}: PropsWithChildren<{ tone: StatusTone }>) {
	return (
		<span
			className={cn(
				"inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 font-medium text-[11px]",
				TONES[tone].pill,
			)}
		>
			<span
				className={cn(
					"size-1.5 shrink-0 rounded-full",
					TONES[tone].dot,
				)}
			/>
			<span className="truncate">{children}</span>
		</span>
	);
}

/* What each connection gives you, and its brand colour, by logo file. */
const BRANDS: Record<string, { tint: string; features: string[] }> = {
	"gmail-logo.png": {
		tint: "#ea4335",
		features: ["Draft replies", "Categorised inbox", "Rules"],
	},
	"outlook-logo.png": {
		tint: "#0a63d1",
		features: ["Draft replies", "Categorised inbox", "Rules"],
	},
	"telegram-logo.svg": {
		tint: "#229ed9",
		features: ["Daily digest", "Scan to connect", "Pause any time"],
	},
	"whatsapp-logo.svg": {
		tint: "#25a35a",
		features: ["Ask about email", "Confirms before sending"],
	},
	"slack-logo.svg": {
		tint: "#611f69",
		features: ["Inbox alerts", "Daily summaries"],
	},
	"googlemeet-logo.svg": {
		tint: "#00897b",
		features: ["Meeting links", "Uses your Gmail"],
	},
	"zoom-mark.svg": {
		tint: "#0b5cff",
		features: ["Meeting links", "While drafting"],
	},
	"zoho-logo.svg": {
		tint: "#d9822b",
		features: ["Meeting links", "While drafting"],
	},
	"Claude_AI_symbol.svg": {
		tint: "#d97757",
		features: ["Claude", "ChatGPT", "You approve scopes"],
	},
};

/* The Outlook logo serves two cards, so the calendar names its own list. */
export const CALENDAR_FEATURES = ["Invite detection", "Scheduling emails"];

/** The card every integration sits in: who it is, what it does, its actions. */
export function IntegrationPanel({
	logo,
	name,
	description,
	status,
	tone,
	features,
	children,
	footer,
}: PropsWithChildren<{
	logo: string;
	name: string;
	description?: ReactNode;
	status: ReactNode;
	tone: StatusTone;
	/** Replaces the list that goes with the logo */
	features?: string[];
	/** Action buttons, kept at the bottom of the card */
	footer?: ReactNode;
}>) {
	const brand = BRANDS[logo.split("/").pop() ?? ""];
	const items = features ?? brand?.features ?? [];

	return (
		<div className="relative isolate flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_26px_44px_-30px_rgba(60,10,120,0.45)]">
			{/* Faint artwork in the brand's colour. */}
			<div className="-z-10 pointer-events-none absolute inset-0 opacity-15 [mask-image:linear-gradient(215deg,black,transparent_55%)]">
				<AsciiArt
					preset="violet"
					color={brand?.tint ?? "#6a14c4"}
					bare
					still
				/>
			</div>
			<div className="flex items-center gap-3.5">
				<LogoTile src={logo} />
				<div className="min-w-0">
					<h3 className="truncate font-semibold text-[17px] text-foreground">
						{name}
					</h3>
					<div className="mt-1">
						<StatusPill tone={tone}>{status}</StatusPill>
					</div>
				</div>
			</div>
			<div className="mt-4 flex-1">
				{description && (
					<p className="text-muted-foreground text-sm leading-relaxed">
						{description}
					</p>
				)}
				{children}
				<ul className="mt-3 flex flex-wrap gap-1.5">
					{items.map((item) => (
						<li
							key={item}
							className="flex items-center gap-1.5 rounded-full border border-border/70 bg-card py-1 pr-2.5 pl-2 text-foreground/75 text-xs"
						>
							<CheckIcon
								className="size-3 shrink-0"
								style={{ color: brand?.tint }}
							/>
							{item}
						</li>
					))}
				</ul>
			</div>
			{footer && (
				<div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-border border-t pt-4">
					{footer}
				</div>
			)}
		</div>
	);
}

export function IntegrationSection({
	title,
	description,
	children,
}: PropsWithChildren<{ title: string; description: string }>) {
	return (
		<section>
			<h2 className="font-semibold text-foreground text-xl tracking-[-0.02em]">
				{title}
			</h2>
			<p className="mt-1 mb-4 max-w-2xl text-muted-foreground text-sm">
				{description}
			</p>
			{children}
		</section>
	);
}
