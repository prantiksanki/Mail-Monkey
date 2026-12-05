"use client";

import { Button } from "@repo/ui/components/button";
import { useSession } from "@saas/auth/hooks/use-session";
import { CreatorModeForm } from "@saas/settings/components/CreatorModeForm";
import { MediaKitForm } from "@saas/settings/components/MediaKitForm";
import { ProfileAnalytics } from "@saas/settings/components/ProfileAnalytics";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useQuery } from "@tanstack/react-query";
import {
	CalendarCheckIcon,
	ExternalLinkIcon,
	LinkIcon,
	type LucideIcon,
	PaletteIcon,
	UserIcon,
} from "lucide-react";
import Link from "next/link";

interface Tile {
	href: string;
	label: string;
	description: string;
	icon: LucideIcon;
	badge?: string;
}

/**
 * Creator tab: one place for the existing creator features — account mode,
 * the public "My Page" editor, bookings, media kit and page analytics. It
 * composes the existing components rather than re-implementing them.
 */
export function CreatorDashboard() {
	const { user } = useSession();
	const accountType =
		(user as { accountType?: string } | null)?.accountType ?? "STANDARD";
	const isCreator = accountType !== "STANDARD";
	const username = (user as { username?: string } | null)?.username;

	const profile = useQuery({
		...orpc.creatorProfiles.me.queryOptions(),
		enabled: isCreator,
	});
	const bookings = useQuery({
		...orpc.creatorProfiles.listMyBookings.queryOptions(),
		enabled: isCreator,
	});
	const pending = (bookings.data ?? []).filter(
		(b) => b.status === "PENDING" || b.status === "ACCEPTING",
	).length;

	const tiles: Tile[] = [
		{
			href: "/app/settings/my-page/profile",
			label: "Profile",
			description: "Photo, name and bio",
			icon: UserIcon,
		},
		{
			href: "/app/settings/my-page/links",
			label: "Links",
			description: "Socials and contact form",
			icon: LinkIcon,
		},
		{
			href: "/app/settings/my-page/booking",
			label: "Booking",
			description: "Weekly availability",
			icon: CalendarCheckIcon,
		},
		{
			href: "/app/settings/my-page/design",
			label: "Design",
			description: "Colors, fonts, wallpaper",
			icon: PaletteIcon,
		},
		{
			href: "/app/bookings",
			label: "Bookings",
			description: "Requests from your page",
			icon: CalendarCheckIcon,
			badge: pending > 0 ? `${pending} pending` : undefined,
		},
	];

	return (
		<div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h1 className="font-semibold text-2xl tracking-tight">
						Creator
					</h1>
					<p className="text-muted-foreground text-sm">
						Your public page, bookings and media kit.
					</p>
				</div>
				{isCreator && username && (
					<Button variant="outline" asChild>
						<a
							href={`/u/${username}`}
							target="_blank"
							rel="noopener noreferrer"
						>
							<ExternalLinkIcon className="mr-2 size-4" />
							View my page
						</a>
					</Button>
				)}
			</div>

			{isCreator && (
				<>
					<section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						<div className="rounded-2xl border bg-card p-4">
							<p className="text-muted-foreground text-xs uppercase tracking-wide">
								Page status
							</p>
							<p className="mt-1 font-semibold text-lg">
								{profile.isLoading
									? "…"
									: profile.data?.enabled
										? "Published"
										: "Not published"}
							</p>
							<p className="text-muted-foreground text-sm">
								{username
									? `/u/${username}`
									: "Set a username in My Page → Profile"}
							</p>
						</div>
						<div className="rounded-2xl border bg-card p-4">
							<p className="text-muted-foreground text-xs uppercase tracking-wide">
								Bookings
							</p>
							<p className="mt-1 font-semibold text-lg">
								{bookings.isLoading
									? "…"
									: `${bookings.data?.length ?? 0} total`}
							</p>
							<p className="text-muted-foreground text-sm">
								{pending > 0
									? `${pending} waiting for your response`
									: "Nothing waiting"}
							</p>
						</div>
						<div className="rounded-2xl border bg-card p-4">
							<p className="text-muted-foreground text-xs uppercase tracking-wide">
								Booking calendar
							</p>
							<p className="mt-1 font-semibold text-lg">
								{profile.data?.bookingEnabled
									? "Accepting bookings"
									: "Bookings off"}
							</p>
							<p className="text-muted-foreground text-sm">
								{profile.data
									? `${profile.data.meetingLengthMinutes}-minute meetings`
									: " "}
							</p>
						</div>
					</section>

					<section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{tiles.map((tile) => {
							const Icon = tile.icon;
							return (
								<Link
									key={tile.href}
									href={tile.href}
									className="group flex items-start gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50"
								>
									<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
										<Icon className="size-5" />
									</span>
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-2 font-medium">
											{tile.label}
											{tile.badge && (
												<span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-[10px] text-primary-foreground">
													{tile.badge}
												</span>
											)}
										</span>
										<span className="block text-muted-foreground text-sm">
											{tile.description}
										</span>
									</span>
								</Link>
							);
						})}
					</section>
				</>
			)}

			<CreatorModeForm />
			{isCreator && (
				<>
					<ProfileAnalytics />
					<MediaKitForm />
				</>
			)}
		</div>
	);
}
