"use client";

import { Button } from "@repo/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { useSession } from "@saas/auth/hooks/use-session";
import { MailboxSwitcher } from "@saas/mailboxes/components/MailboxSwitcher";
import { useSelectedMailbox } from "@saas/mailboxes/lib/selected-mailbox-context";
import { signOutAndRedirect } from "@saas/shared/lib/sign-out";
import { UserAvatar } from "@shared/components/UserAvatar";
import {
	AlarmClockIcon,
	BanIcon,
	BookUserIcon,
	ClockIcon,
	FileTextIcon,
	InboxIcon,
	LogOutIcon,
	type LucideIcon,
	MailsIcon,
	MoreVerticalIcon,
	SendIcon,
	SettingsIcon,
	ShieldAlertIcon,
	TrashIcon,
	UserIcon,
} from "lucide-react";
import Link from "next/link";

interface MenuLink {
	href: string;
	label: string;
	icon: LucideIcon;
}

/** Secondary mail folders — the classic views, one tap away. */
const FOLDERS: MenuLink[] = [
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
	{
		href: "/app/mailboxes?folder=spam",
		label: "Spam",
		icon: ShieldAlertIcon,
	},
	{ href: "/app/mailboxes?folder=all", label: "All mail", icon: MailsIcon },
	{
		href: "/app/mailboxes?folder=inbox",
		label: "Classic inbox",
		icon: InboxIcon,
	},
];

const CONTACTS: MenuLink[] = [
	{ href: "/app/directory", label: "Contacts", icon: BookUserIcon },
	{
		href: "/app/directory?view=blocked",
		label: "Blocked senders",
		icon: BanIcon,
	},
];

/**
 * Chat screen header (WhatsApp-style): title and mailbox on the left; the
 * folders menu (⋮) and the profile/avatar menu on the right.
 */
export function ChatsTopBar() {
	const { user } = useSession();
	const { setSelectedMailboxId } = useSelectedMailbox();

	return (
		<div className="flex items-center gap-2">
			<h1 className="font-semibold text-2xl tracking-tight">Chats</h1>
			<div className="ml-auto flex items-center gap-1">
				<div className="hidden sm:block">
					<MailboxSwitcher
						onSwitch={(id) => setSelectedMailboxId(id)}
					/>
				</div>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Folders and more"
						>
							<MoreVerticalIcon className="size-5" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-56">
						<DropdownMenuLabel>Folders</DropdownMenuLabel>
						{FOLDERS.map((item) => (
							<MenuLinkItem key={item.href} item={item} />
						))}
						<DropdownMenuSeparator />
						{CONTACTS.map((item) => (
							<MenuLinkItem key={item.href} item={item} />
						))}
					</DropdownMenuContent>
				</DropdownMenu>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							aria-label="Profile and settings"
							className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
						>
							<UserAvatar
								name={user?.name ?? ""}
								avatarUrl={user?.image}
								className="size-9"
							/>
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-60">
						<DropdownMenuLabel className="font-normal">
							<p className="truncate font-medium">{user?.name}</p>
							<p className="truncate text-muted-foreground text-xs">
								{user?.email}
							</p>
						</DropdownMenuLabel>
						<div className="px-2 py-1.5 sm:hidden">
							<MailboxSwitcher
								onSwitch={(id) => setSelectedMailboxId(id)}
							/>
						</div>
						<DropdownMenuSeparator />
						<MenuLinkItem
							item={{
								href: "/app/profile",
								label: "Profile",
								icon: UserIcon,
							}}
						/>
						<MenuLinkItem
							item={{
								href: "/app/settings/general",
								label: "Settings",
								icon: SettingsIcon,
							}}
						/>
						<DropdownMenuSeparator />
						<DropdownMenuItem onSelect={signOutAndRedirect}>
							<LogOutIcon className="mr-2 size-4" />
							Sign out
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</div>
	);
}

function MenuLinkItem({ item }: { item: MenuLink }) {
	const Icon = item.icon;
	return (
		<DropdownMenuItem asChild>
			<Link href={item.href}>
				<Icon className="mr-2 size-4 text-muted-foreground" />
				{item.label}
			</Link>
		</DropdownMenuItem>
	);
}
