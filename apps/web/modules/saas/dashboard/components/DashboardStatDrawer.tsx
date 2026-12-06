"use client";

import { AsciiArt } from "@repo/ui/components/ascii-art";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/components/sheet";
import {
	Clock3Icon,
	InboxIcon,
	MailOpenIcon,
	ShieldCheckIcon,
	SparklesIcon,
	UsersIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";

export type StatDrawerKind =
	| "processed"
	| "rulesFired"
	| "timeSaved"
	| "rulesActive"
	| "inboxZero"
	| "priority"
	| "topSenders";

interface BreakdownRow {
	id: string;
	label: string;
	value: number | string;
	numeric: number;
}

interface DashboardStatDrawerProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	kind: StatDrawerKind | null;
	title: string;
	subtitle: string;
	rows: BreakdownRow[];
	emptyLabel: string;
}

export function DashboardStatDrawer({
	open,
	onOpenChange,
	kind,
	title,
	subtitle,
	rows,
	emptyLabel,
}: DashboardStatDrawerProps) {
	const t = useTranslations();
	const max = rows.reduce((m, r) => Math.max(m, r.numeric), 0) || 1;
	const total = rows.reduce((sum, r) => sum + r.numeric, 0) || 1;
	const Icon =
		kind === "processed"
			? MailOpenIcon
			: kind === "rulesFired"
				? SparklesIcon
				: kind === "timeSaved"
					? Clock3Icon
					: kind === "inboxZero"
						? InboxIcon
						: kind === "topSenders"
							? UsersIcon
							: ShieldCheckIcon;

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				side="right"
				// A floating card. The sheet joins class names without merging,
				// so overrides need the important mark.
				className="inset-y-3! right-3! flex h-auto! w-[calc(100%-1.5rem)]! flex-col gap-0 overflow-hidden rounded-[28px] border! border-border/60 bg-card p-0! shadow-[0_40px_90px_-30px_rgba(40,12,90,0.55)] sm:max-w-md! [&>button]:top-5 [&>button]:right-5 [&>button]:z-10 [&>button]:size-9 [&>button]:bg-white/15 [&>button]:text-white [&>button]:opacity-100 [&>button]:ring-offset-0 [&>button]:backdrop-blur [&>button]:focus:ring-0 [&>button]:hover:bg-white/30 [&>button]:focus-visible:ring-2 [&>button]:focus-visible:ring-white"
			>
				<SheetHeader className="relative isolate m-2 overflow-hidden rounded-[22px] bg-[#150829] p-6 text-left text-white">
					<AsciiArt preset="violet" className="-z-10" />
					<div className="-z-10 absolute inset-0 bg-gradient-to-tr from-[#150829] via-[#150829]/80 to-[#150829]/10" />
					<div className="mb-8 flex items-center gap-2.5">
						<span className="flex size-9 items-center justify-center rounded-full bg-white/15 backdrop-blur">
							<Icon className="size-4" />
						</span>
						<span className="font-medium text-sm text-white/80">
							{t("dashboard.drawer.eyebrow")}
						</span>
					</div>
					<SheetTitle className="font-medium text-3xl text-white leading-[1.1] tracking-[-0.03em]">
						{title}
					</SheetTitle>
					<SheetDescription className="text-sm text-white/70 leading-6">
						{subtitle}
					</SheetDescription>
				</SheetHeader>
				<div className="flex-1 overflow-y-auto px-3 pt-1 pb-3">
					{rows.length === 0 ? (
						<div className="flex min-h-[260px] flex-col items-center justify-center px-6 text-center">
							<div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
								<Icon className="size-5" />
							</div>
							<p className="font-medium text-sm">{emptyLabel}</p>
							<p className="mt-2 max-w-xs text-muted-foreground text-xs leading-6">
								Once activity starts flowing in, this panel will
								break it down into the clearest contributing
								rows.
							</p>
						</div>
					) : (
						<ol className="space-y-1">
							{rows.map((row, index) => (
								<li
									key={`${kind}-${row.id}`}
									className="flex items-center gap-3.5 rounded-2xl p-3 transition-colors hover:bg-muted/60"
								>
									<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-medium text-primary text-sm">
										{index + 1}
									</span>
									<div className="min-w-0 flex-1">
										<div className="flex items-baseline justify-between gap-3">
											<span className="truncate font-medium text-sm">
												{row.label}
											</span>
											<span className="shrink-0 font-semibold text-sm tabular-nums">
												{row.value}
											</span>
										</div>
										<div className="mt-2 flex items-center gap-3">
											<div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
												<div
													className="h-full rounded-full bg-gradient-to-r from-[#6a14c4] to-[#b45cff]"
													style={{
														width: `${Math.round((row.numeric / max) * 100)}%`,
													}}
												/>
											</div>
											<span className="w-9 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
												{Math.round(
													(row.numeric / total) * 100,
												)}
												%
											</span>
										</div>
									</div>
								</li>
							))}
						</ol>
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}
