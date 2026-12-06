import { cn } from "@repo/ui";
import type { ReactNode } from "react";

export const ACCENT = "#6a14c4";

export function Eyebrow({ children }: { children: ReactNode }) {
	return (
		<span className="font-medium text-[#6a14c4] text-[13px] uppercase tracking-[0.18em]">
			{children}
		</span>
	);
}

export function SectionHeader({
	eyebrow,
	title,
	intro,
	center = true,
}: {
	eyebrow: ReactNode;
	title: ReactNode;
	intro?: ReactNode;
	center?: boolean;
}) {
	return (
		<div className={cn("max-w-2xl", center && "mx-auto text-center")}>
			<Eyebrow>{eyebrow}</Eyebrow>
			<h2 className="mt-3 font-medium text-[32px] text-foreground leading-[1.12] tracking-[-0.02em] sm:text-[44px]">
				{title}
			</h2>
			{intro && (
				<p className="mt-4 text-[17px] text-muted-foreground leading-relaxed">
					{intro}
				</p>
			)}
		</div>
	);
}

const COLUMNS = {
	2: "sm:grid-cols-2",
	3: "sm:grid-cols-3",
	4: "sm:grid-cols-2 lg:grid-cols-4",
} as const;

/** Evenly sized bordered cards, each with a number or icon on top. */
export function CardGrid({
	items,
	columns,
	icons,
	accent = ACCENT,
}: {
	items: { title: string; description?: string }[];
	columns: keyof typeof COLUMNS;
	icons?: ReactNode[];
	accent?: string;
}) {
	return (
		<ul className={cn("grid grid-cols-1 gap-4", COLUMNS[columns])}>
			{items.map((item, index) => (
				<li
					key={item.title}
					className="hover:-translate-y-1 rounded-2xl border border-border bg-card p-6 text-left transition-all duration-300 hover:shadow-[0_24px_50px_-30px_rgba(60,10,120,0.45)] sm:p-7"
				>
					<span
						className="flex size-11 items-center justify-center rounded-xl font-medium text-[15px]"
						style={{ background: `${accent}14`, color: accent }}
					>
						{icons?.[index] ?? index + 1}
					</span>
					<h3 className="mt-5 font-medium text-[19px] text-foreground leading-snug">
						{item.title}
					</h3>
					{item.description && (
						<p className="mt-2 text-[15px] text-muted-foreground leading-relaxed">
							{item.description}
						</p>
					)}
				</li>
			))}
		</ul>
	);
}

export function FaqCards({
	items,
}: {
	items: { question: string; answer: string }[];
}) {
	return (
		<div className="flex flex-col gap-3">
			{items.map((item) => (
				<details
					key={item.question}
					className="group rounded-2xl border border-border bg-card p-5 open:shadow-[0_24px_50px_-34px_rgba(60,10,120,0.45)] sm:p-6"
				>
					<summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-[17px] text-foreground">
						{item.question}
						<span
							aria-hidden="true"
							className="text-[#6a14c4] text-xl transition-transform duration-200 group-open:rotate-45"
						>
							+
						</span>
					</summary>
					<p className="mt-3 text-[15px] text-muted-foreground leading-relaxed">
						{item.answer}
					</p>
				</details>
			))}
		</div>
	);
}
