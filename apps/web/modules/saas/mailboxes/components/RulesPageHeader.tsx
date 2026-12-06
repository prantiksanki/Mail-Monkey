"use client";

import type { MailboxType } from "@repo/database/prisma/zod";
import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Switch } from "@repo/ui/components/switch";
import { ChevronDownIcon, PlusIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

interface RulesPageHeaderProps {
	mailboxEmail: string;
	activeCount: number;
	pausedCount: number;
	watchEnabled: boolean;
	canWatch: boolean;
	onWatchToggle: (enabled: boolean) => void;
	watchPending: boolean;
	/**
	 * Creates a rule. In the normal (single-mailbox) view this is called
	 * with no argument — the rule targets whichever mailbox is selected. In
	 * "All mailboxes" view, a rule always has to target one specific
	 * mailbox, so `onCreate` is called with that mailbox's id once the user
	 * picks it from the dropdown below.
	 */
	onCreate: (mailboxId?: string) => void;
	/** Set when the Rules page is viewing "All mailboxes" combined. */
	isAllScope?: boolean;
	mailboxes?: Pick<MailboxType, "id" | "email" | "provider">[];
}

export function RulesPageHeader({
	mailboxEmail,
	activeCount,
	pausedCount,
	watchEnabled,
	canWatch,
	onWatchToggle,
	watchPending,
	onCreate,
	isAllScope = false,
	mailboxes = [],
}: RulesPageHeaderProps) {
	const t = useTranslations();
	const totalCount = activeCount + pausedCount;

	return (
		<div className="flex flex-col gap-6 pb-8 lg:flex-row lg:items-end lg:justify-between">
			<div className="min-w-0">
				<p className="font-medium text-primary text-xs uppercase tracking-[0.18em]">
					{t("rules.pageHeader.eyebrow")}
				</p>
				<h1 className="mt-2 text-balance font-semibold text-4xl leading-[1.05] tracking-[-0.03em]">
					{t("rules.title")}
				</h1>
				<p className="mt-3 max-w-xl text-muted-foreground text-sm">
					{totalCount === 0
						? t("rules.pageHeader.subtitleEmpty")
						: t("rules.pageHeader.subtitle", {
								count: totalCount,
								email: mailboxEmail,
							})}
				</p>
			</div>

			<div className="flex flex-col gap-3 lg:items-end">
				<div className="flex flex-wrap items-center gap-2">
					<span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary-soft px-3 py-1 font-medium text-primary-deep text-xs">
						<span className="size-1.5 rounded-full bg-primary" />
						{t("rules.pageHeader.active", { count: activeCount })}
					</span>
					<span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 font-medium text-foreground text-xs">
						{t("rules.pageHeader.paused", { count: pausedCount })}
					</span>
					{isAllScope ? (
						<span className="inline-flex items-center gap-2 rounded-full border border-border bg-muted px-3 py-1 font-medium text-foreground text-xs">
							{watchEnabled
								? "Watching on at least one inbox"
								: "Not watching"}
							<span className="normal-case tracking-normal">
								· pick an inbox to change it
							</span>
						</span>
					) : (
						<span
							className={cn(
								"inline-flex items-center gap-2 rounded-full border px-3 py-1 font-medium text-xs",
								watchEnabled
									? "border-primary/30 bg-primary-soft text-primary-deep"
									: "border-border bg-muted text-foreground",
							)}
						>
							<Switch
								checked={watchEnabled}
								onCheckedChange={onWatchToggle}
								disabled={!canWatch || watchPending}
								aria-label={t("rules.pageHeader.watching")}
							/>
							{watchEnabled
								? t("rules.pageHeader.watching")
								: t("rules.pageHeader.notWatching")}
							{!canWatch && (
								<span className="text-foreground">
									· {t("rules.pageHeader.watchRequiresPro")}
								</span>
							)}
						</span>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Button
						asChild
						variant="outline"
						size="sm"
						className="rounded-lg"
					>
						<Link href="/app/rules/assistant">
							<SparklesIcon className="size-4" />
							{t("rules.createWithAi")}
						</Link>
					</Button>
					{isAllScope ? (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="primary"
									size="sm"
									className="rounded-lg"
								>
									<PlusIcon className="size-4" />
									{t("rules.createRule")}
									<ChevronDownIcon className="size-3.5" />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end" className="w-72">
								<div className="px-2 py-1.5 text-muted-foreground text-xs">
									A rule watches one inbox — pick which:
								</div>
								{mailboxes.map((m) => (
									<DropdownMenuItem
										key={m.id}
										className="cursor-pointer"
										onClick={() => onCreate(m.id)}
									>
										{m.email}
										<span className="ml-auto text-muted-foreground text-xs">
											{m.provider === "GOOGLE"
												? "Gmail"
												: "Outlook"}
										</span>
									</DropdownMenuItem>
								))}
							</DropdownMenuContent>
						</DropdownMenu>
					) : (
						<Button
							variant="primary"
							className="rounded-lg"
							size="sm"
							onClick={() => onCreate()}
						>
							<PlusIcon className="size-4" />
							{t("rules.createRule")}
						</Button>
					)}
				</div>
			</div>
		</div>
	);
}
