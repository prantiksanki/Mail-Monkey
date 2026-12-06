import { cn } from "@repo/ui";
import { ArrowUpIcon, CheckIcon, SparklesIcon } from "lucide-react";
import Image from "next/image";
import NextLink from "next/link";

import type { MockRow } from "../lib/mock-rows";

const TILES = [
	"radial-gradient(120% 90% at 0% 70%, #c7b4f0 0%, transparent 60%), linear-gradient(135deg, #f3e8fb, #e3dcfa)",
	"radial-gradient(110% 90% at 15% 10%, #f6d3b0 0%, transparent 55%), linear-gradient(135deg, #fbe9e0, #f8e1ec)",
	"radial-gradient(110% 100% at 100% 100%, #b9cfe6 0%, transparent 60%), linear-gradient(135deg, #f1f6ec, #ebe2f4)",
	"radial-gradient(100% 90% at 75% 0%, #dcb4f2 0%, transparent 55%), linear-gradient(135deg, #dde9fa, #f0e4f7)",
];

const panel =
	"w-full rounded-xl bg-white shadow-[0_18px_40px_-22px_rgba(40,10,90,0.45)]";

const initials = (name: string) =>
	name
		.split(" ")
		.slice(0, 2)
		.map((word) => word.charAt(0))
		.join("");

function Spark() {
	return (
		<span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#6a14c4]/10 text-[#6a14c4]">
			<SparklesIcon className="size-3.5" />
		</span>
	);
}

function RuleMock({ rows }: { rows: MockRow[] }) {
	const first = rows[0];
	const steps = [
		`Pick up “${first?.name ?? "the new mail"}”`,
		`Label it ${first?.tag ?? "Important"}`,
		"Remind you if it needs a reply",
	];
	return (
		<div className={cn(panel, "p-4")}>
			<div className="flex items-start gap-2.5">
				<Spark />
				<p className="text-[13px] text-neutral-400 leading-snug">
					<span className="font-medium text-neutral-900">
						Mail Monkey
					</span>{" "}
					is running a rule
				</p>
			</div>
			<p className="mt-3 text-[10px] text-neutral-500 uppercase tracking-[0.16em]">
				Steps
			</p>
			<ol className="mt-2 space-y-2.5">
				{steps.map((step, index) => (
					<li
						key={step}
						className="flex gap-2 text-[12px] text-neutral-700 leading-snug"
					>
						<span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-[9px]">
							{index + 1}
						</span>
						{step}
					</li>
				))}
			</ol>
		</div>
	);
}

const TASKS = [
	{
		label: "Reading new mail",
		icons: ["gmail-logo.png", "outlook-logo.png", "zoho-logo.svg"],
	},
	{
		label: "Checking calendar",
		icons: [
			"google-calendar-logo.svg",
			"googlemeet-logo.svg",
			"zoom-mark.svg",
		],
	},
	{
		label: "Preparing alerts",
		icons: ["telegram-logo.svg", "whatsapp-logo.svg"],
	},
];

function TaskMock() {
	return (
		<div className="w-full space-y-2">
			<div className="flex items-center gap-2 rounded-xl border border-[#6a14c4]/20 bg-[#f0e7fd] p-3">
				<SparklesIcon className="size-3.5 shrink-0 text-[#6a14c4]" />
				<p className="flex-1 text-[12px] text-neutral-900">
					What needs me today?
				</p>
				<span className="flex size-6 items-center justify-center rounded-full bg-[#6a14c4] text-white">
					<ArrowUpIcon className="size-3.5" />
				</span>
			</div>
			<ul className="divide-y divide-white/10 rounded-xl bg-neutral-950 text-white shadow-xl">
				{TASKS.map((task) => (
					<li
						key={task.label}
						className="flex items-center gap-2 p-3"
					>
						<span className="flex-1 truncate text-[12px]">
							{task.label}
						</span>
						<span className="-space-x-1.5 flex">
							{task.icons.map((icon) => (
								<span
									key={icon}
									className="flex size-5 items-center justify-center rounded-full bg-white"
								>
									<Image
										src={`/images/${icon}`}
										alt=""
										width={12}
										height={12}
										className="size-3 object-contain"
									/>
								</span>
							))}
						</span>
						<span className="flex size-4 items-center justify-center rounded-full bg-white text-neutral-950">
							<CheckIcon className="size-2.5" />
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function SummaryMock({ rows }: { rows: MockRow[] }) {
	return (
		<div className="w-full space-y-2">
			<div className={cn(panel, "p-3.5")}>
				<p className="text-[11px] text-neutral-500">
					Needs your attention
				</p>
				<p className="mt-1 font-medium text-[28px] text-neutral-900 leading-none">
					{Math.min(rows.length, 3)}
					<span className="ml-1.5 text-[12px] text-neutral-400">
						today
					</span>
				</p>
			</div>
			<ul className={cn(panel, "divide-y divide-neutral-100 px-3")}>
				{rows.slice(0, 3).map((row) => (
					<li
						key={row.name}
						className="flex items-center gap-2 py-2.5"
					>
						<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#f6e7dc] text-[9px] text-neutral-700">
							{initials(row.name)}
						</span>
						<span className="min-w-0 flex-1 truncate text-[12px] text-neutral-900">
							{row.name}
						</span>
						<span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700">
							{row.tag}
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

const DOTS = ["bg-rose-500", "bg-emerald-500", "bg-[#6a14c4]", "bg-amber-500"];

function ListMock({ rows }: { rows: MockRow[] }) {
	return (
		<ul className={cn(panel, "divide-y divide-neutral-100 px-3.5")}>
			{rows.slice(0, 4).map((row, index) => (
				<li key={row.name} className="flex items-center gap-2 py-3">
					<span
						className={cn(
							"size-2 shrink-0 rounded-full",
							DOTS[index],
						)}
					/>
					<span className="min-w-0 flex-1 truncate text-[12px] text-neutral-900">
						{row.name}
					</span>
					<span className="shrink-0 text-[11px] text-neutral-500">
						{row.tag}
					</span>
				</li>
			))}
		</ul>
	);
}

export interface SuiteItem {
	title: string;
	description?: string;
	/** Adds a "Learn more" link */
	href?: string;
	/** Sample rows for this card, if it differs from its neighbours */
	rows?: MockRow[];
}

/** A row of cards, each with a small product mockup on a soft gradient. */
export function SuiteCards({
	items,
	rows = [],
	columns = 4,
}: {
	items: SuiteItem[];
	rows?: MockRow[];
	columns?: 3 | 4;
}) {
	return (
		<ul
			className={cn(
				"grid grid-cols-1 gap-x-6 gap-y-12 text-left sm:grid-cols-2",
				columns === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3",
			)}
		>
			{items.map((item, index) => {
				const sample = item.rows ?? rows;
				const mocks = [
					<RuleMock key="rule" rows={sample} />,
					<TaskMock key="task" />,
					<SummaryMock key="summary" rows={sample} />,
					<ListMock key="list" rows={sample} />,
				];
				return (
					<li key={item.title} className="group">
						<div
							aria-hidden="true"
							className="flex h-[300px] items-center justify-center overflow-hidden px-5"
							style={{ background: TILES[index % TILES.length] }}
						>
							<div className="group-hover:-translate-y-1.5 flex w-full max-w-[280px] justify-center transition-transform duration-300">
								{mocks[index % mocks.length]}
							</div>
						</div>
						<h3 className="mt-6 font-medium text-[19px] text-foreground leading-snug">
							{item.title}
						</h3>
						{item.description && (
							<p className="mt-2 text-[16px] text-muted-foreground leading-relaxed">
								{item.description}
							</p>
						)}
						{item.href && (
							<NextLink
								href={item.href}
								prefetch
								aria-label={`Learn more about ${item.title}`}
								className="mt-1 inline-block text-[16px] text-muted-foreground underline underline-offset-4 hover:text-[#6a14c4]"
							>
								Learn more.
							</NextLink>
						)}
					</li>
				);
			})}
		</ul>
	);
}
