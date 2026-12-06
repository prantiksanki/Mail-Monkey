"use client";

import { cn } from "@repo/ui";
import { AsciiArt } from "@repo/ui/components/ascii-art";
import { UserAvatar } from "@shared/components/UserAvatar";
import {
	ArrowUpIcon,
	ArrowUpRightIcon,
	CheckCheckIcon,
	Clock3Icon,
	FlagIcon,
	InboxIcon,
	MailOpenIcon,
	PlusIcon,
	SearchIcon,
	SparklesIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { DASH_CARD, DASH_TITLE } from "./dashboard-styles";

export interface OverviewDay {
	day: string;
	processed: number;
	fired: number;
}

export interface OverviewSender {
	fromEmail: string;
	from: string;
	count: number;
}

export interface OverviewMailbox {
	id: string;
	label: string;
	href: string;
	/** Logo path; mail servers without one get a generic icon */
	logo?: string;
}

const ROWS = 8;
const COLUMNS = 14;

/* Each card's dots: lit ones in its colour, the rest a faint tint of it. */
const DOT_COLORS = {
	purple: ["bg-primary", "bg-primary/15"],
	amber: ["bg-amber-500", "bg-amber-500/20"],
	pink: ["bg-pink-500", "bg-pink-500/18"],
	green: ["bg-emerald-500", "bg-emerald-500/20"],
} as const;

type DotColor = keyof typeof DOT_COLORS;

/** A grid of dots; `lit` decides which ones take the strong colour. */
function DotGrid({
	color,
	lit,
}: {
	color: DotColor;
	lit: (column: number, rowFromBottom: number) => boolean;
}) {
	const [on, off] = DOT_COLORS[color];
	return (
		<span aria-hidden="true" className="flex shrink-0 gap-[3px]">
			{Array.from({ length: COLUMNS }, (_, column) => (
				<span key={column} className="flex flex-col-reverse gap-[3px]">
					{Array.from({ length: ROWS }, (_, row) => (
						<span
							key={row}
							className={cn(
								"size-[5px] rounded-full",
								lit(column, row) ? on : off,
							)}
						/>
					))}
				</span>
			))}
		</span>
	);
}

/** One pair of columns per day, as tall as that day's value. */
function DotChart({ values, color }: { values: number[]; color: DotColor }) {
	const max = Math.max(...values, 1);
	return (
		<DotGrid
			color={color}
			lit={(column, row) => {
				const value = values[Math.floor(column / 2)] ?? 0;
				return (
					value > 0 &&
					row < Math.max(1, Math.round((value / max) * ROWS))
				);
			}}
		/>
	);
}

/** Lights `filled` dots, column by column from the left. */
function DotGauge({ filled, color }: { filled: number; color: DotColor }) {
	return (
		<DotGrid
			color={color}
			lit={(column, row) => column * ROWS + row < filled}
		/>
	);
}

function StatCard({
	icon: Icon,
	tint,
	title,
	value,
	note,
	chart,
	onClick,
}: {
	icon: typeof InboxIcon;
	tint: string;
	title: string;
	value: ReactNode;
	note?: ReactNode;
	chart?: ReactNode;
	onClick?: () => void;
}) {
	const Element = onClick ? "button" : "div";
	return (
		<Element
			type={onClick ? "button" : undefined}
			onClick={onClick}
			className={cn(
				DASH_CARD,
				"flex flex-col gap-4 text-left",
				onClick && "transition-colors hover:border-primary/40",
			)}
		>
			<span className="flex items-center gap-2.5">
				<span
					className={cn(
						"flex size-8 items-center justify-center rounded-lg",
						tint,
					)}
				>
					<Icon className="size-4" />
				</span>
				<span className={cn(DASH_TITLE, "flex-1 truncate")}>
					{title}
				</span>
				{onClick && (
					<ArrowUpRightIcon className="size-4 shrink-0 text-foreground/40" />
				)}
			</span>
			<span className="flex items-end justify-between gap-3">
				<span>
					<span className="block font-medium text-[32px] leading-none tracking-[-0.035em]">
						{value}
					</span>
					{note && (
						<span className="mt-2 block text-foreground/50 text-xs">
							{note}
						</span>
					)}
				</span>
				{chart}
			</span>
		</Element>
	);
}

/** The dashboard: greeting, headline numbers and tables. */
export function DashboardOverview({
	title,
	subtitle,
	headerSlot,
	alert,
	processed,
	processedNote,
	timeSaved,
	priority,
	inboxZero,
	days,
	senders,
	overview,
	insight,
	mailboxes,
	onOpenProcessed,
	onOpenTimeSaved,
	onOpenInboxZero,
	onViewAllSenders,
	onAddMailbox,
}: {
	title: string;
	subtitle: string;
	headerSlot?: ReactNode;
	alert?: ReactNode;
	processed: number;
	processedNote: string;
	timeSaved: string;
	priority: number;
	inboxZero: number;
	days: OverviewDay[];
	senders: OverviewSender[];
	overview: ReactNode;
	insight: string;
	mailboxes: OverviewMailbox[];
	onOpenProcessed: () => void;
	onOpenTimeSaved: () => void;
	onOpenInboxZero: () => void;
	onViewAllSenders: () => void;
	onAddMailbox: () => void;
}) {
	const [query, setQuery] = useState("");
	const needle = query.trim().toLowerCase();
	const visible = senders.filter((sender) =>
		`${sender.from} ${sender.fromEmail}`.toLowerCase().includes(needle),
	);
	const most = Math.max(...senders.map((sender) => sender.count), 1);

	return (
		<div className="mx-auto max-w-[1400px] space-y-5">
			<div className="flex flex-wrap items-end justify-between gap-4">
				<div>
					<h1 className="font-medium text-3xl tracking-[-0.025em]">
						{title}
					</h1>
					<p className="mt-1 text-foreground/50 text-sm">
						{subtitle}
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					{headerSlot}
					<button
						type="button"
						onClick={onAddMailbox}
						className="flex h-9 items-center gap-2 rounded-lg bg-foreground px-4 font-medium text-[13px] text-background transition-opacity hover:opacity-85"
					>
						<PlusIcon className="size-4" />
						Add mailbox
					</button>
				</div>
			</div>

			{alert}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<StatCard
					icon={MailOpenIcon}
					tint="bg-primary-soft text-primary"
					title="Processed today"
					value={processed}
					note={processedNote}
					chart={
						<DotChart
							values={days.map((item) => item.processed)}
							color="purple"
						/>
					}
					onClick={onOpenProcessed}
				/>
				<StatCard
					icon={Clock3Icon}
					tint="bg-amber-500/12 text-amber-600"
					title="Time saved"
					value={timeSaved}
					note="Estimated from rules today"
					chart={
						<DotChart
							values={days.map((item) => item.fired)}
							color="amber"
						/>
					}
					onClick={onOpenTimeSaved}
				/>
				<StatCard
					icon={FlagIcon}
					tint="bg-pink-500/12 text-pink-600"
					title="Priority"
					value={priority}
					note="Need your attention"
					chart={<DotGauge filled={priority} color="pink" />}
				/>
				<StatCard
					icon={CheckCheckIcon}
					tint="bg-emerald-500/12 text-emerald-600"
					title="Inbox zero"
					value={`${inboxZero}%`}
					chart={
						<DotGauge
							filled={Math.round(
								(inboxZero / 100) * ROWS * COLUMNS,
							)}
							color="green"
						/>
					}
					onClick={onOpenInboxZero}
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<section className={cn(DASH_CARD, "min-w-0 p-0")}>
					<div className="flex flex-wrap items-center justify-between gap-3 p-5">
						<h2 className={DASH_TITLE}>Top senders</h2>
						<div className="flex items-center gap-3">
							<label className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-foreground/40">
								<SearchIcon className="size-3.5" />
								<input
									type="search"
									value={query}
									onChange={(event) =>
										setQuery(event.target.value)
									}
									placeholder="Search"
									aria-label="Search senders"
									className="w-32 bg-transparent text-[13px] text-foreground outline-none"
								/>
							</label>
							{senders.length > 0 && (
								<button
									type="button"
									onClick={onViewAllSenders}
									className="font-medium text-primary text-xs hover:underline"
								>
									View all
								</button>
							)}
						</div>
					</div>
					<table className="w-full table-fixed text-sm">
						<thead className="border-border border-y bg-muted/50 text-foreground/50 text-xs">
							<tr>
								<th className="px-5 py-2 text-left font-normal">
									Sender
								</th>
								<th className="hidden py-2 text-left font-normal md:table-cell">
									Email
								</th>
								<th className="w-36 px-5 py-2 text-right font-normal">
									Emails
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border">
							{visible.map((sender) => (
								<tr key={sender.fromEmail}>
									<td className="px-5 py-3">
										<span className="flex items-center gap-2.5">
											<UserAvatar
												name={
													sender.from ||
													sender.fromEmail
												}
												className="size-7 shrink-0 rounded-full text-[10px]"
											/>
											<span className="truncate">
												{sender.from ||
													sender.fromEmail}
											</span>
										</span>
									</td>
									<td className="hidden truncate py-3 text-foreground/50 md:table-cell">
										{sender.fromEmail}
									</td>
									<td className="px-5 py-3">
										<span className="flex items-center justify-end gap-3">
											<span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
												<span
													className="block h-full rounded-full bg-primary"
													style={{
														width: `${(sender.count / most) * 100}%`,
													}}
												/>
											</span>
											<span className="w-8 text-right tabular-nums">
												{sender.count}
											</span>
										</span>
									</td>
								</tr>
							))}
						</tbody>
					</table>
					{visible.length === 0 && (
						<p className="px-5 py-10 text-center text-foreground/45 text-sm">
							{needle
								? "No sender matches that."
								: "Senders appear here once mail arrives."}
						</p>
					)}
				</section>

				<div className="flex min-w-0 flex-col gap-4">
					{overview}
					<section className={DASH_CARD}>
						<h2 className={DASH_TITLE}>Your inboxes</h2>
						<ul className="mt-3 space-y-1">
							{mailboxes.map((mailbox) => (
								<li key={mailbox.id}>
									<a
										href={mailbox.href}
										target="_blank"
										rel="noopener noreferrer"
										className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-muted/60"
									>
										<span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border">
											{mailbox.logo ? (
												<Image
													src={mailbox.logo}
													alt=""
													width={14}
													height={14}
													className="size-3.5 object-contain"
												/>
											) : (
												<InboxIcon className="size-3.5" />
											)}
										</span>
										<span className="min-w-0 flex-1 truncate">
											{mailbox.label}
										</span>
										<ArrowUpRightIcon className="size-4 shrink-0 text-foreground/40" />
									</a>
								</li>
							))}
						</ul>
					</section>
				</div>
			</div>

			<section className="relative isolate overflow-hidden rounded-2xl bg-[#150829] p-6 sm:p-10">
				<AsciiArt preset="violet" className="-z-10" />
				{/* Darkens the artwork so the text stays readable. */}
				<div className="-z-10 absolute inset-0 bg-gradient-to-r from-[#150829]/92 via-[#150829]/65 to-[#150829]/10" />
				<div className="flex flex-col gap-6 text-white lg:flex-row lg:items-center lg:justify-between">
					<div className="min-w-0">
						<span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs backdrop-blur">
							<SparklesIcon className="size-3.5" />
							Pops assistant
						</span>
						<h2 className="mt-4 font-medium text-3xl leading-[1.1] tracking-[-0.025em] sm:text-4xl">
							Ask your inbox anything.
						</h2>
						<p className="mt-2 max-w-md text-[15px] text-white/70 leading-relaxed">
							{insight || "Search, reply and clean up by chat."}
						</p>
					</div>
					<Link
						href="/app/rules/assistant"
						className="group flex w-full items-center gap-3 rounded-full border border-white/20 bg-white/10 py-2 pr-2 pl-5 shadow-[0_24px_48px_-24px_rgba(0,0,0,0.8)] backdrop-blur-md transition-colors hover:border-white/40 hover:bg-white/15 lg:max-w-md"
					>
						<span className="min-w-0 flex-1 truncate text-sm text-white/70">
							Search, reply, schedule, clean up…
						</span>
						<span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-[#5a0eac] transition-transform group-hover:scale-105">
							<ArrowUpIcon className="size-5" />
							<span className="sr-only">Open the assistant</span>
						</span>
					</Link>
				</div>
			</section>
		</div>
	);
}
