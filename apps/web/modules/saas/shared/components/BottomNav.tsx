"use client";

import { cn } from "@repo/ui";
import {
	BookUserIcon,
	MessagesSquareIcon,
	MicIcon,
	SparklesIcon,
	UserCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
	{
		href: "/app/chats",
		label: "Home",
		icon: MessagesSquareIcon,
		// Home also covers the classic inbox and the dashboard.
		match: ["/app/chats", "/app/mailboxes"],
	},
	{
		href: "/app/creator",
		label: "Creator",
		icon: SparklesIcon,
		match: ["/app/creator", "/app/bookings", "/app/settings/my-page"],
	},
	{
		href: "/app/voice",
		label: "Voice",
		icon: MicIcon,
		match: ["/app/voice"],
		center: true,
	},
	{
		href: "/app/directory",
		label: "Directory",
		icon: BookUserIcon,
		match: ["/app/directory"],
	},
	{
		href: "/app/profile",
		label: "Profile",
		icon: UserCircleIcon,
		match: ["/app/profile", "/app/settings"],
	},
] as const;

/**
 * Primary navigation: a fixed bottom bar on every screen size. It sits in the
 * normal page flow (not over the content), so nothing is hidden behind it.
 * Everything that used to live in the sidebar is reachable from Profile.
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
					const active = tab.match.some(
						(prefix) =>
							pathname === prefix ||
							pathname.startsWith(`${prefix}/`),
					);
					const Icon = tab.icon;
					if ("center" in tab && tab.center) {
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
