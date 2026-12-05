"use client";

import { cn } from "@repo/ui";
import {
	CalendarDaysIcon,
	LayoutDashboardIcon,
	MessagesSquareIcon,
	MicIcon,
	WorkflowIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface NavTab {
	href: string;
	label: string;
	icon: typeof MicIcon;
	/** Path prefixes that light this tab up. */
	match: string[];
	/** Exact paths only (the dashboard lives at /app itself). */
	exact?: string[];
	center?: boolean;
}

const TABS: NavTab[] = [
	{
		href: "/app/chats",
		label: "Chat",
		icon: MessagesSquareIcon,
		// Chat also covers the folders (Sent, Drafts…) and the directory.
		match: ["/app/chats", "/app/mailboxes", "/app/directory"],
	},
	{
		href: "/app/calendar",
		label: "Calendar",
		icon: CalendarDaysIcon,
		match: ["/app/calendar"],
	},
	{
		href: "/app/voice",
		label: "Voice",
		icon: MicIcon,
		match: ["/app/voice"],
		center: true,
	},
	{
		href: "/app",
		label: "Dashboard",
		icon: LayoutDashboardIcon,
		match: ["/app/analytics", "/app/activity", "/app/intelligence"],
		exact: ["/app"],
	},
	{
		href: "/app/rules",
		label: "Rules",
		icon: WorkflowIcon,
		match: ["/app/rules"],
	},
];

/**
 * Primary navigation: a fixed bottom bar on every screen size. It sits in the
 * normal page flow (not over the content), so nothing is hidden behind it.
 * Profile, settings and the mail folders live in the chat header menus.
 */
export function BottomNav() {
	const pathname = usePathname();
	return (
		<nav
			aria-label="Main"
			className="z-30 shrink-0 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-card/80"
		>
			<ul className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center">
				{TABS.map((tab) => {
					const active =
						tab.exact?.includes(pathname) ||
						tab.match.some(
							(prefix) =>
								pathname === prefix ||
								pathname.startsWith(`${prefix}/`),
						);
					const Icon = tab.icon;
					if (tab.center) {
						return (
							<li key={tab.href} className="flex justify-center">
								<Link
									href={tab.href}
									aria-label="Voice assistant"
									aria-current={active ? "page" : undefined}
									className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-primary/40"
								>
									<Icon className="size-6" />
								</Link>
							</li>
						);
					}
					return (
						<li key={tab.href}>
							<Link
								href={tab.href}
								aria-current={active ? "page" : undefined}
								className={cn(
									"flex flex-col items-center gap-1 py-1.5 text-[11px] font-medium transition-colors",
									active
										? "text-primary"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								<span
									className={cn(
										"flex h-7 w-12 items-center justify-center rounded-full transition-colors",
										active && "bg-primary/10",
									)}
								>
									<Icon className="size-5" />
								</span>
								{tab.label}
							</Link>
						</li>
					);
				})}
			</ul>
		</nav>
	);
}
