"use client";

import { cn } from "@repo/ui";
import {
	AnimatedCard,
	CardBody,
	CardDescription,
	CardVisual,
	Visual2,
} from "@repo/ui/components/animated-card-diagram";
import { MailIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import {
	CATEGORY_CONFIG,
	type DashboardCategoryKey,
} from "./DashboardCategoryDonut";
import { DASH_CARD, DASH_TITLE } from "./dashboard-styles";

interface DashboardInboxOverviewProps {
	categoryBreakdown: Array<{ category: DashboardCategoryKey; count: number }>;
	categorizedTotal: number;
	uncategorizedCount: number;
}

const CATEGORY_ORDER: DashboardCategoryKey[] = [
	"PRIMARY",
	"NEWSLETTER",
	"PROMOTION",
	"SOCIAL",
];

export function DashboardInboxOverview({
	categoryBreakdown,
	categorizedTotal,
	uncategorizedCount,
}: DashboardInboxOverviewProps) {
	const t = useTranslations();
	const countByCategory = new Map(
		categoryBreakdown.map((c) => [c.category, c.count]),
	);
	const rows = CATEGORY_ORDER.map((category) => ({
		category,
		count: countByCategory.get(category) ?? 0,
	}));

	const isEmpty = categorizedTotal === 0 && uncategorizedCount === 0;
	// The biggest category and its share of the sorted mail.
	const top = [...rows].sort((a, b) => b.count - a.count)[0];
	const share =
		top && categorizedTotal > 0 ? (top.count / categorizedTotal) * 100 : 0;

	return (
		<div className={cn(DASH_CARD, "flex flex-col gap-2")}>
			<div className="mb-2 flex items-center justify-between">
				<p className={DASH_TITLE}>
					{t("dashboard.inboxOverview.title")}
				</p>
			</div>

			{isEmpty ? (
				<div className="flex min-h-[150px] flex-col items-center justify-center text-center">
					<div className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
						<MailIcon className="size-5" />
					</div>
					<p className="text-sm text-foreground/72">
						{t("dashboard.inboxOverview.empty")}
					</p>
				</div>
			) : (
				<AnimatedCard className="rounded-2xl">
					<CardVisual>
						<Visual2
							percent={share}
							caption={
								top
									? `${CATEGORY_CONFIG[top.category].label} lead`
									: "Sorting your mail"
							}
							detail={`${top?.count ?? 0} of ${categorizedTotal} emails`}
							pills={rows.map((row) => ({
								label: `${CATEGORY_CONFIG[row.category].label} ${row.count}`,
								color: CATEGORY_CONFIG[row.category].color,
							}))}
							mainColor={
								top
									? CATEGORY_CONFIG[top.category].color
									: "var(--primary)"
							}
							secondaryColor="#c4b5fd"
						/>
					</CardVisual>
					{/* The same figures in text, for touch and screen readers. */}
					<CardBody>
						<CardDescription>
							{categorizedTotal} sorted emails. Hover the chart
							for the split.
						</CardDescription>
						<ul className="grid grid-cols-2 gap-x-6 gap-y-2 pt-2">
							{rows.map((row) => (
								<li
									key={row.category}
									className="flex items-center justify-between gap-2 text-sm"
								>
									<span className="flex items-center gap-2 text-foreground/72">
										<span
											className="size-2 shrink-0 rounded-full"
											style={{
												backgroundColor:
													CATEGORY_CONFIG[
														row.category
													].color,
											}}
										/>
										{CATEGORY_CONFIG[row.category].label}
									</span>
									<span className="font-medium tabular-nums">
										{row.count}
									</span>
								</li>
							))}
						</ul>
						{uncategorizedCount > 0 && (
							<p className="mt-1 text-foreground/40 text-xs">
								{t("dashboard.inboxOverview.stillClassifying", {
									count: uncategorizedCount,
								})}
							</p>
						)}
					</CardBody>
				</AnimatedCard>
			)}
		</div>
	);
}
