"use client";

import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useSession } from "@saas/auth/hooks/use-session";
import { DashboardInboxOverview } from "@saas/dashboard/components/DashboardInboxOverview";
import { DashboardOverview } from "@saas/dashboard/components/DashboardOverview";
import { DashboardPaymentAlert } from "@saas/dashboard/components/DashboardPaymentAlert";
import {
	DashboardStatDrawer,
	type StatDrawerKind,
} from "@saas/dashboard/components/DashboardStatDrawer";
import {
	useAllMailboxesDashboardSummaryQuery,
	useDashboardSummaryQuery,
} from "@saas/dashboard/lib/dashboard-api";
import { AddMailboxDialog } from "@saas/mailboxes/components/AddMailboxDialog";
import { MailboxScopeSwitcher } from "@saas/mailboxes/components/MailboxScopeSwitcher";
import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import { getMailProviderInboxUrl } from "@saas/mailboxes/lib/mail-provider-links";
import {
	useAllMailboxesStatsQuery,
	useAllMailboxesWatchStatusQuery,
	useMailboxStatsQuery,
	useWatchStatusQuery,
} from "@saas/mailboxes/lib/rules-api";
import {
	ALL_MAILBOXES_SCOPE,
	useSelectedMailbox,
} from "@saas/mailboxes/lib/selected-mailbox-context";
import { MailPlusIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useNow, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

const SECONDS_SAVED_PER_FIRE = 20;

export default function UserStart() {
	const t = useTranslations();
	const format = useFormatter();
	const now = useNow({ updateInterval: 60_000 });
	const { user } = useSession();
	const { selectedMailboxId } = useSelectedMailbox();
	const { data: mailboxes = [], isLoading: mailboxesLoading } =
		useMailboxesQuery();

	const isAllScope = selectedMailboxId === ALL_MAILBOXES_SCOPE;
	const singleMailboxId = isAllScope ? null : selectedMailboxId;
	const allMailboxIds = isAllScope ? mailboxes.map((m) => m.id) : [];

	// Hooks run unconditionally either way — whichever scope isn't active
	// just fetches nothing (guarded by `enabled` / an empty id list).
	const singleStats = useMailboxStatsQuery(singleMailboxId);
	const combinedStats = useAllMailboxesStatsQuery(allMailboxIds);
	const stats = isAllScope ? combinedStats.data : singleStats.data;
	const statsLoading = isAllScope
		? combinedStats.isLoading
		: singleStats.isLoading;

	const singleSummary = useDashboardSummaryQuery(singleMailboxId);
	const combinedSummary = useAllMailboxesDashboardSummaryQuery(allMailboxIds);
	const summary = isAllScope ? combinedSummary.data : singleSummary.data;

	const singleWatch = useWatchStatusQuery(singleMailboxId);
	const combinedWatch = useAllMailboxesWatchStatusQuery(allMailboxIds);
	const isWatching = isAllScope
		? combinedWatch.isWatching
		: (singleWatch.data?.watchEnabled ?? false);

	const [openDrawer, setOpenDrawer] = useState<StatDrawerKind | null>(null);
	const [isAddMailboxOpen, setIsAddMailboxOpen] = useState(false);

	const processedToday = stats?.processedToday ?? 0;
	const processedYesterday = stats?.processedYesterday ?? 0;
	const firedToday = stats?.firedToday ?? 0;

	const totalSeconds = firedToday * SECONDS_SAVED_PER_FIRE;
	const totalMinutes = Math.floor(totalSeconds / 60);
	const timeSavedLabel =
		totalMinutes >= 60
			? t("dashboard.stats.timeSaved.value", {
					hours: Math.floor(totalMinutes / 60),
					minutes: totalMinutes % 60,
				})
			: totalMinutes >= 1
				? t("dashboard.stats.timeSaved.valueShort", {
						minutes: totalMinutes,
					})
				: // Under a minute: show seconds so any rule fire registers
					// instead of flooring to "0m".
					t("dashboard.stats.timeSaved.valueSeconds", {
						seconds: totalSeconds,
					});

	const processedDeltaPct =
		processedYesterday > 0
			? Math.round(
					((processedToday - processedYesterday) /
						processedYesterday) *
						100,
				)
			: null;
	const processedTrend = (() => {
		if (processedDeltaPct === null) {
			return {
				text: t("dashboard.stats.processed.trendFlat"),
				tone: "flat" as const,
			};
		}
		if (processedDeltaPct > 0) {
			return {
				text: t("dashboard.stats.processed.trendUp", {
					percent: processedDeltaPct,
				}),
				tone: "up" as const,
			};
		}
		if (processedDeltaPct < 0) {
			return {
				text: t("dashboard.stats.processed.trendDown", {
					percent: Math.abs(processedDeltaPct),
				}),
				tone: "down" as const,
			};
		}
		return {
			text: t("dashboard.stats.processed.trendFlat"),
			tone: "flat" as const,
		};
	})();

	const drawerProps = useMemo(() => {
		if (!openDrawer || !stats) {
			return null;
		}
		switch (openDrawer) {
			case "processed":
				return {
					title: t("dashboard.drawer.processed.title", {
						count: stats.breakdownByRule24h.reduce(
							(sum, r) => sum + r.count,
							0,
						),
					}),
					subtitle: t("dashboard.drawer.processed.subtitle"),
					emptyLabel: t("dashboard.drawer.processed.empty"),
					rows: stats.breakdownByRule24h.map((r) => ({
						id: r.id,
						label: r.name,
						value: r.count,
						numeric: r.count,
					})),
				};
			case "timeSaved":
				return {
					title: t("dashboard.drawer.timeSaved.title", {
						minutes: totalMinutes,
					}),
					subtitle: t("dashboard.drawer.timeSaved.subtitle"),
					emptyLabel: t("dashboard.drawer.timeSaved.empty"),
					rows: stats.actionsBreakdown24h.map((a) => {
						const mins = Math.max(
							Math.round((a.count * SECONDS_SAVED_PER_FIRE) / 60),
							0,
						);
						return {
							id: a.type,
							label: t(
								`rules.ruleForm.actionTypes.${a.type}` as const,
							),
							value:
								mins > 0
									? t(
											"dashboard.stats.timeSaved.valueShort",
											{
												minutes: mins,
											},
										)
									: `${a.count}×`,
							numeric: a.count,
						};
					}),
				};
			case "topSenders":
				return {
					title: t("dashboard.drawer.topSenders.title"),
					subtitle: t("dashboard.drawer.topSenders.subtitle"),
					emptyLabel: t("dashboard.drawer.topSenders.empty"),
					rows: (summary?.topSenders ?? []).map((s) => ({
						id: s.fromEmail,
						label: s.from || s.fromEmail,
						value: s.count,
						numeric: s.count,
					})),
				};
		}
	}, [openDrawer, stats, totalMinutes, summary, t]);

	if (!mailboxesLoading && mailboxes.length === 0) {
		return (
			<div className="mx-auto max-w-xl rounded-[28px] border border-dashed border-border/70 bg-muted/30 p-10 text-center">
				<div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-background">
					<MailPlusIcon className="size-6 text-foreground/60" />
				</div>
				<h2 className="font-medium text-2xl tracking-[-0.02em]">
					{t("dashboard.emptyMailbox.title")}
				</h2>
				<p className="mt-2 text-foreground/60 text-sm">
					{t("dashboard.emptyMailbox.description")}
				</p>
				<Button asChild className="mt-5">
					<Link href="/app/mailboxes">
						{t("dashboard.emptyMailbox.cta")}
					</Link>
				</Button>
			</div>
		);
	}

	if (statsLoading && !stats) {
		return (
			<div className="space-y-8">
				<Skeleton className="h-24 w-full" />
				<div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
					<Skeleton className="h-40 w-full" />
					<Skeleton className="h-40 w-full" />
					<Skeleton className="h-40 w-full" />
					<Skeleton className="h-40 w-full" />
				</div>
				<Skeleton className="h-72 w-full" />
			</div>
		);
	}

	const firstName = (user?.name ?? "").split(" ")[0] ?? "";
	const updatedAt = singleStats.dataUpdatedAt;

	return (
		<>
			<DashboardOverview
				title={
					firstName ? `Welcome back, ${firstName}` : "Welcome back"
				}
				subtitle={
					isAllScope
						? `Combined across ${mailboxes.length} mailboxes`
						: updatedAt
							? `Last updated ${format.relativeTime(
									// Never in the future if the data is newer than the clock tick.
									new Date(
										Math.min(updatedAt, now.getTime()),
									),
									now,
								)}`
							: format.dateTime(now, {
									weekday: "long",
									month: "long",
									day: "numeric",
								})
				}
				headerSlot={
					<>
						<span className="flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-[13px]">
							<span
								className={
									isWatching
										? "size-2 rounded-full bg-emerald-500"
										: "size-2 rounded-full bg-foreground/30"
								}
							/>
							{isWatching
								? t("dashboard.watching")
								: t("dashboard.notWatching")}
						</span>
						{(stats?.errorsToday ?? 0) > 0 && (
							<span className="flex h-9 items-center rounded-lg bg-destructive/10 px-3 text-[13px] text-destructive">
								Errors today: {stats?.errorsToday}
							</span>
						)}
						<MailboxScopeSwitcher />
					</>
				}
				alert={<DashboardPaymentAlert />}
				processed={processedToday}
				processedNote={processedTrend.text}
				timeSaved={timeSavedLabel}
				priority={summary?.priorityCount ?? 0}
				inboxZero={summary?.inboxZeroPercent ?? 0}
				days={stats?.sparkline7d ?? []}
				senders={summary?.topSenders ?? []}
				overview={
					<DashboardInboxOverview
						categoryBreakdown={summary?.categoryBreakdown ?? []}
						categorizedTotal={summary?.categorizedTotal ?? 0}
						uncategorizedCount={summary?.uncategorizedCount ?? 0}
					/>
				}
				insight={summary?.aiInsight ?? ""}
				mailboxes={mailboxes.map((mailbox) => ({
					id: mailbox.id,
					label:
						mailbox.provider === "IMAP"
							? "Open mail app"
							: mailbox.provider === "GOOGLE"
								? "Open in Gmail"
								: "Open in Outlook",
					href: getMailProviderInboxUrl(mailbox),
					logo:
						mailbox.provider === "IMAP"
							? undefined
							: mailbox.provider === "GOOGLE"
								? "/images/gmail-logo.png"
								: "/images/outlook-logo.png",
				}))}
				onOpenProcessed={() => setOpenDrawer("processed")}
				onOpenTimeSaved={() => setOpenDrawer("timeSaved")}
				onOpenInboxZero={() => setOpenDrawer("inboxZero")}
				onViewAllSenders={() => setOpenDrawer("topSenders")}
				onAddMailbox={() => setIsAddMailboxOpen(true)}
			/>

			<DashboardStatDrawer
				open={!!openDrawer}
				onOpenChange={(open) => {
					if (!open) {
						setOpenDrawer(null);
					}
				}}
				kind={openDrawer}
				title={drawerProps?.title ?? ""}
				subtitle={drawerProps?.subtitle ?? ""}
				rows={drawerProps?.rows ?? []}
				emptyLabel={drawerProps?.emptyLabel ?? ""}
			/>

			<AddMailboxDialog
				open={isAddMailboxOpen}
				onOpenChange={setIsAddMailboxOpen}
				existingMailboxes={mailboxes}
			/>
		</>
	);
}
