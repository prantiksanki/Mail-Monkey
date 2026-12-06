"use client";

import { Button } from "@repo/ui/components/button";
import { useSession } from "@saas/auth/hooks/use-session";
import { MailboxSwitcher } from "@saas/mailboxes/components/MailboxSwitcher";
import { useSelectedMailbox } from "@saas/mailboxes/lib/selected-mailbox-context";
import { signOutAndRedirect } from "@saas/shared/lib/sign-out";
import { UserAvatar } from "@shared/components/UserAvatar";
import {
	ActivityIcon,
	AlarmClockIcon,
	BanIcon,
	BarChart3Icon,
	BellIcon,
	BookUserIcon,
	BotIcon,
	BrainIcon,
	CalendarIcon,
	ChevronRightIcon,
	ClockIcon,
	CreditCardIcon,
	FileTextIcon,
	InboxIcon,
	LayoutDashboardIcon,
	LockIcon,
	LogOutIcon,
	type LucideIcon,
	MailsIcon,
	PaletteIcon,
	PlaneIcon,
	PlugIcon,
	SendIcon,
	SettingsIcon,
	ShieldIcon,
	SmileIcon,
	SparklesIcon,
	TrashIcon,
	TriangleAlertIcon,
	WalletIcon,
	WorkflowIcon,
} from "lucide-react";
import Link from "next/link";
import { config as webConfig } from "@/config";

interface Entry {
	href: string;
	label: string;
	icon: LucideIcon;
}

const MAIL: Entry[] = [
	{
		href: "/app/mailboxes?folder=inbox",
		label: "Inbox (classic view)",
		icon: InboxIcon,
	},
	{ href: "/app/mailboxes?folder=all", label: "All emails", icon: MailsIcon },
	{ href: "/app/mailboxes?folder=sent", label: "Sent", icon: SendIcon },
	{
		href: "/app/mailboxes?folder=drafts",
		label: "Drafts",
		icon: FileTextIcon,
	},
	{
		href: "/app/mailboxes?folder=scheduled",
		label: "Scheduled",
		icon: ClockIcon,
	},
	{
		href: "/app/mailboxes?folder=snoozed",
		label: "Snoozed",
		icon: AlarmClockIcon,
	},
	{ href: "/app/mailboxes?folder=trash", label: "Trash", icon: TrashIcon },
];

const WORKSPACE: Entry[] = [
	{ href: "/app/directory", label: "Contacts directory", icon: BookUserIcon },
	{
		href: "/app/directory?view=blocked",
		label: "Blocked senders",
		icon: BanIcon,
	},
	...(webConfig.ui.showCreatorMode
		? [{ href: "/app/creator", label: "Creator", icon: SparklesIcon }]
		: []),
	{ href: "/app", label: "Dashboard", icon: LayoutDashboardIcon },
	{ href: "/app/calendar", label: "Calendar", icon: CalendarIcon },
	...(webConfig.ui.showBills
		? [
				{
					href: "/app/payment-tracking",
					label: "Payments",
					icon: WalletIcon,
				},
			]
		: []),
	{ href: "/app/rules", label: "Rules", icon: WorkflowIcon },
	{ href: "/app/rules/assistant", label: "AI rule assistant", icon: BotIcon },
	{ href: "/app/activity", label: "Activity", icon: ActivityIcon },
	{ href: "/app/analytics", label: "Analytics", icon: BarChart3Icon },
	{ href: "/app/intelligence", label: "Inbox intelligence", icon: BrainIcon },
];

const SETTINGS: Entry[] = [
	{ href: "/app/settings/general", label: "General", icon: SettingsIcon },
	{
		href: "/app/settings/avatar",
		label: "Customize avatar",
		icon: SmileIcon,
	},
	{
		href: "/app/settings/avatar-studio",
		label: "Avatar Studio",
		icon: PaletteIcon,
	},
	{
		href: "/app/settings/notifications",
		label: "Notifications",
		icon: BellIcon,
	},
	{
		href: "/app/settings/off-duty",
		label: "Off duty",
		icon: PlaneIcon,
	},
	...(webConfig.ui.showIntegrations
		? [
				{
					href: "/app/settings/integrations",
					label: "Integrations",
					icon: PlugIcon,
				},
			]
		: []),
	{ href: "/app/settings/billing", label: "Billing", icon: CreditCardIcon },
	{ href: "/app/settings/security", label: "Security", icon: LockIcon },
	{
		href: "/app/settings/danger-zone",
		label: "Danger zone",
		icon: TriangleAlertIcon,
	},
];

/**
 * Profile tab: the account plus every section that used to live in the
 * sidebar, so nothing became unreachable with the move to bottom navigation.
 */
export function ProfileHub() {
	const { user } = useSession();
	const { setSelectedMailboxId } = useSelectedMailbox();

	return (
		<div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
			<section className="flex items-center gap-4 rounded-2xl border bg-card p-4">
				<UserAvatar
					name={user?.name ?? ""}
					avatarUrl={user?.image}
					className="size-14"
				/>
				<div className="min-w-0 flex-1">
					<p className="truncate font-semibold text-lg">
						{user?.name}
					</p>
					<p className="truncate text-muted-foreground text-sm">
						{user?.email}
					</p>
				</div>
				<Button variant="outline" size="sm" asChild>
					<Link href="/app/settings/general">Edit</Link>
				</Button>
			</section>

			<section className="flex flex-col gap-2">
				<h2 className="px-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">
					Mailbox
				</h2>
				<div className="rounded-2xl border bg-card p-2">
					<MailboxSwitcher
						onSwitch={(id) => setSelectedMailboxId(id)}
					/>
				</div>
			</section>

			<EntryGroup title="Mail" entries={MAIL} />
			<EntryGroup title="Workspace" entries={WORKSPACE} />
			<EntryGroup title="Settings" entries={SETTINGS} />
			{user?.role === "admin" && (
				<EntryGroup
					title="Admin"
					entries={[
						{
							href: "/app/admin",
							label: "Admin",
							icon: ShieldIcon,
						},
					]}
				/>
			)}

			<Button
				variant="outline"
				onClick={signOutAndRedirect}
				className="self-start"
			>
				<LogOutIcon className="mr-2 size-4" />
				Sign out
			</Button>
		</div>
	);
}

function EntryGroup({ title, entries }: { title: string; entries: Entry[] }) {
	return (
		<section className="flex flex-col gap-2">
			<h2 className="px-1 font-medium text-muted-foreground text-xs uppercase tracking-wide">
				{title}
			</h2>
			<ul className="divide-y overflow-hidden rounded-2xl border bg-card">
				{entries.map((entry) => {
					const Icon = entry.icon;
					return (
						<li key={entry.href}>
							<Link
								href={entry.href}
								className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
							>
								<Icon className="size-5 text-muted-foreground" />
								<span className="flex-1 text-sm">
									{entry.label}
								</span>
								<ChevronRightIcon className="size-4 text-muted-foreground" />
							</Link>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
