import { GripVerticalIcon } from "lucide-react";
import type * as React from "react";

import { cn } from "../lib";

/** Column title with its card count. */
export function KanbanColumnHeader({
	title,
	count,
	aside,
}: {
	title: string;
	count: number;
	aside?: React.ReactNode;
}) {
	return (
		<div className="mb-4 flex items-center justify-between gap-3 px-1">
			<h2 className="flex items-center gap-2 font-bold text-foreground text-sm">
				{title}
				<span className="rounded-full bg-foreground/[0.08] px-2 py-0.5 font-semibold text-muted-foreground text-xs">
					{count}
				</span>
			</h2>
			{aside && (
				<span className="truncate font-medium text-muted-foreground text-xs">
					{aside}
				</span>
			)}
		</div>
	);
}

export function KanbanTag({
	dot,
	className,
	children,
}: {
	/** Class of the small coloured dot, if the tag has one */
	dot?: string;
	className?: string;
	children: React.ReactNode;
}) {
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-md bg-foreground/[0.06] px-2 py-1 font-semibold text-[11px] text-foreground/80 uppercase tracking-wide",
				className,
			)}
		>
			{dot && <span className={cn("size-1.5 rounded-full", dot)} />}
			{children}
		</span>
	);
}

/** The inside of a card: tags and menu, title, text, and a footer of details. */
export function KanbanCardBody({
	tags,
	menu,
	title,
	description,
	highlight,
	meta,
	avatar,
}: {
	tags: React.ReactNode;
	menu?: React.ReactNode;
	title: string;
	description?: string;
	/** A figure worth standing out, such as an amount */
	highlight?: React.ReactNode;
	meta: React.ReactNode;
	avatar?: React.ReactNode;
}) {
	return (
		<>
			{/* Shows on hover that the card can be dragged. */}
			<GripVerticalIcon
				aria-hidden="true"
				className="-translate-y-1/2 absolute top-1/2 left-0.5 size-4 text-muted-foreground/50 opacity-0 transition-opacity group-hover:opacity-100"
			/>
			<div className="flex items-start justify-between gap-2">
				<div className="flex flex-wrap gap-2">{tags}</div>
				{menu}
			</div>
			<div className="mt-3">
				<h3 className="line-clamp-2 font-bold text-[15px] text-foreground leading-snug">
					{title}
				</h3>
				{description && (
					<p className="mt-1.5 line-clamp-2 text-muted-foreground text-sm leading-relaxed">
						{description}
					</p>
				)}
				{highlight && (
					<p className="mt-2 font-bold text-foreground text-lg tracking-[-0.02em]">
						{highlight}
					</p>
				)}
			</div>
			<div className="mt-4 flex items-center justify-between gap-3 border-border border-t pt-3">
				<div className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 font-medium text-muted-foreground text-xs">
					{meta}
				</div>
				{avatar}
			</div>
		</>
	);
}

export const KANBAN_CARD =
	"group relative w-full cursor-grab rounded-2xl border border-border bg-card p-5 text-left shadow-sm transition-shadow duration-200 hover:shadow-md active:cursor-grabbing";
