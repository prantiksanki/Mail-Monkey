"use client";

import { LocaleLink, useLocalePathname } from "@i18n/routing";
import {
	Sheet,
	SheetContent,
	SheetTitle,
	SheetTrigger,
} from "@repo/ui/components/sheet";
import { useSession } from "@saas/auth/hooks/use-session";
import { MenuIcon } from "lucide-react";
import Image from "next/image";
import NextLink from "next/link";
import { useEffect, useState } from "react";
import { config } from "@/config";

interface IntegrationLink {
	label: string;
	href: string;
	description: string;
	icon?: string;
}

interface MenuItemGroup {
	label: string;
	items: IntegrationLink[];
}

interface MenuItem {
	label: string;
	href: string;
	// Flat dropdown (single list), e.g. Integrations.
	children?: IntegrationLink[];
	// Grouped dropdown (two columns with a sub-header each), e.g. Solutions.
	groups?: MenuItemGroup[];
	// Shown as a full-width link under a grouped dropdown.
	viewAllHref?: string;
	viewAllLabel?: string;
}

// Add a new integration by appending an entry to `children` below.
const menuItems: MenuItem[] = [
	{
		label: "Features",
		href: "/#features",
		children: [
			{
				label: "AI Agents",
				href: "/features/ai-agents",
				description:
					"Claude, ChatGPT, Grok — connected to your mailbox via MCP",
			},
		],
	},
	// Placeholders: the pages behind these are not built yet, so no sub-pages.
	{ label: "Solutions", href: "#" },
	{ label: "Integrations", href: "#" },
	{ label: "Resources", href: "#" },
	{ label: "About", href: "#" },
];

export function NavBar() {
	const { user } = useSession();
	const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
	const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
	const [isScrolled, setIsScrolled] = useState(false);
	const localePathname = useLocalePathname();

	const isHomePage =
		localePathname === "/" || /^\/[a-z]{2}$/.test(localePathname);
	const isLegalPage =
		localePathname.includes("/legal") ||
		localePathname.includes("/privacy") ||
		localePathname.includes("/terms");

	useEffect(() => {
		setMobileMenuOpen(false);
	}, [localePathname]);

	useEffect(() => {
		const onScroll = () => setIsScrolled(window.scrollY > 8);
		onScroll();
		window.addEventListener("scroll", onScroll, { passive: true });
		return () => window.removeEventListener("scroll", onScroll);
	}, []);

	if (isLegalPage) {
		return null;
	}

	return (
		<div
			className={`fixed top-0 right-0 left-0 z-50 border-b bg-white px-4 sm:px-6 ${isHomePage && !isScrolled ? "border-transparent" : "border-slate-200/70"}`}
			data-test="navigation"
			style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
		>
			<nav
				className={`relative mx-auto flex h-20 ${isHomePage ? "max-w-[max(82rem,min(80vw,120rem))]" : "max-w-[82rem]"} items-center justify-between lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-stretch ${isHomePage ? "border-slate-200/70 border-x" : ""}`}
			>
				<div
					className={`flex items-center gap-4 px-4 sm:px-10 xl:gap-8 ${isHomePage ? "lg:border-slate-200/70 lg:border-r" : ""}`}
				>
					{/* Logo */}
					<LocaleLink
						href="/"
						className="flex shrink-0 items-center gap-2 leading-none hover:no-underline"
					>
						<Image
							src="/images/mailmonkey-icon.png"
							alt=""
							width={221}
							height={160}
							className="-translate-y-[4px] h-6 w-auto"
							priority
						/>
						<span className="text-[18px] font-extrabold tracking-[-0.03em] text-slate-950">
							{config.appName}
						</span>
					</LocaleLink>

					{/* Desktop menu links */}
					{/* biome-ignore lint/a11y/noStaticElementInteractions: hover tracking only, links inside remain keyboard-accessible */}
					<div
						className="hidden items-center lg:flex"
						onMouseLeave={() => setHoveredIndex(null)}
					>
						{menuItems.map((menuItem, index) => {
							const hasDropdown =
								menuItem.children != null ||
								menuItem.groups != null;
							const isDropdownOpen =
								hasDropdown && hoveredIndex === index;
							return (
								// biome-ignore lint/a11y/noStaticElementInteractions: hover tracking only, link inside remains keyboard-accessible
								<div
									key={menuItem.label}
									className="relative"
									onMouseEnter={() => setHoveredIndex(index)}
									onMouseLeave={() => setHoveredIndex(null)}
								>
									<LocaleLink
										href={menuItem.href}
										className="block rounded-full px-2.5 py-2 text-[14px] font-medium text-slate-700 transition-colors hover:text-slate-950 hover:no-underline xl:px-3.5"
										prefetch
									>
										{menuItem.label}
									</LocaleLink>

									{menuItem.children && isDropdownOpen && (
										<div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3">
											<div className="w-[320px] rounded-2xl border border-border bg-background p-2 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.25)]">
												<p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
													{menuItem.label}
												</p>
												{menuItem.children.map(
													(child) => (
														<LocaleLink
															key={child.label}
															href={child.href}
															className="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-muted hover:no-underline"
															prefetch
														>
															{child.icon && (
																<Image
																	src={
																		child.icon
																	}
																	alt=""
																	width={22}
																	height={22}
																	className="mt-0.5 size-[22px] shrink-0 object-contain"
																/>
															)}
															<span className="flex flex-col">
																<span className="text-[13px] font-semibold normal-case tracking-normal text-foreground">
																	{
																		child.label
																	}
																</span>
																<span className="text-[12px] normal-case tracking-normal text-muted-foreground">
																	{
																		child.description
																	}
																</span>
															</span>
														</LocaleLink>
													),
												)}
											</div>
										</div>
									)}

									{menuItem.groups && isDropdownOpen && (
										<div className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3">
											<div className="grid w-[520px] grid-cols-2 gap-1 rounded-2xl border border-border bg-background p-2 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.25)]">
												{menuItem.groups.map(
													(group) => (
														<div key={group.label}>
															<p className="px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
																{group.label}
															</p>
															{group.items.map(
																(child) => (
																	<LocaleLink
																		key={
																			child.label
																		}
																		href={
																			child.href
																		}
																		className="flex flex-col rounded-xl px-3 py-2 transition-colors hover:bg-muted hover:no-underline"
																		prefetch
																	>
																		<span className="text-[13px] font-semibold normal-case tracking-normal text-foreground">
																			{
																				child.label
																			}
																		</span>
																		<span className="text-[12px] normal-case tracking-normal text-muted-foreground">
																			{
																				child.description
																			}
																		</span>
																	</LocaleLink>
																),
															)}
														</div>
													),
												)}
												{menuItem.viewAllHref && (
													<LocaleLink
														href={
															menuItem.viewAllHref
														}
														className="col-span-2 mt-1 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-primary transition-colors hover:bg-muted hover:no-underline"
														prefetch
													>
														{menuItem.viewAllLabel ??
															"View all"}{" "}
														→
													</LocaleLink>
												)}
											</div>
										</div>
									)}
								</div>
							);
						})}
					</div>
				</div>

				{/* CTA buttons + mobile trigger */}
				<div className="flex shrink-0 items-center justify-end gap-2 pr-4 sm:pr-10">
					<NextLink
						href={user ? "/app" : "/auth/signup"}
						className="hidden whitespace-nowrap rounded-full border border-slate-300 px-6 py-2.5 text-[14px] font-semibold text-slate-950 transition-colors hover:bg-slate-100 hover:no-underline lg:inline-flex"
					>
						{user ? "Dashboard" : "Try now"}
					</NextLink>

					{/* Mobile hamburger */}
					<Sheet
						open={mobileMenuOpen}
						onOpenChange={setMobileMenuOpen}
					>
						<SheetTrigger asChild>
							<button
								type="button"
								className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground lg:hidden"
								aria-label="Menu"
							>
								<MenuIcon className="size-5" />
							</button>
						</SheetTrigger>
						<SheetContent
							className="w-[var(--sidebar-width)] border-[#2c3e5a]/15 bg-white text-[#1a2a3a]"
							side="right"
						>
							<SheetTitle className="text-[#1a2a3a]">
								Menu
							</SheetTitle>
							<div className="mt-4 flex flex-col items-start gap-1">
								{menuItems.map((menuItem) => (
									<div
										key={menuItem.label}
										className="w-full"
									>
										<LocaleLink
											href={menuItem.href}
											onClick={() =>
												setMobileMenuOpen(false)
											}
											className="block px-2 py-2 text-base font-medium text-[#1a2a3a]"
											prefetch
										>
											{menuItem.label}
										</LocaleLink>
										{menuItem.children && (
											<div className="mb-1 flex flex-col border-[#1a2a3a]/10 border-l pl-3">
												{menuItem.children.map(
													(child) => (
														<LocaleLink
															key={child.label}
															href={child.href}
															onClick={() =>
																setMobileMenuOpen(
																	false,
																)
															}
															className="flex items-center gap-2 px-2 py-2 text-sm font-medium text-[#1a2a3a]/80"
															prefetch
														>
															{child.icon && (
																<Image
																	src={
																		child.icon
																	}
																	alt=""
																	width={18}
																	height={18}
																	className="size-[18px] shrink-0 object-contain"
																/>
															)}
															{child.label}
														</LocaleLink>
													),
												)}
											</div>
										)}
										{menuItem.groups && (
											<div className="mb-1 flex flex-col border-[#1a2a3a]/10 border-l pl-3">
												{menuItem.groups.map(
													(group) => (
														<div
															key={group.label}
															className="mt-2"
														>
															<p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1a2a3a]/50">
																{group.label}
															</p>
															{group.items.map(
																(child) => (
																	<LocaleLink
																		key={
																			child.label
																		}
																		href={
																			child.href
																		}
																		onClick={() =>
																			setMobileMenuOpen(
																				false,
																			)
																		}
																		className="flex items-center px-2 py-2 text-sm font-medium text-[#1a2a3a]/80"
																		prefetch
																	>
																		{
																			child.label
																		}
																	</LocaleLink>
																),
															)}
														</div>
													),
												)}
											</div>
										)}
									</div>
								))}
								<NextLink
									href={user ? "/app" : "/auth/signup"}
									onClick={() => setMobileMenuOpen(false)}
									className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-border bg-[#0663DA] px-4 py-3 text-sm font-bold text-primary-foreground shadow-[2px_2px_0px_0px_#00388F] transition-all hover:translate-x-px hover:translate-y-px hover:bg-[#0663DA]/90 hover:shadow-[1px_1px_0px_0px_#00388F]"
								>
									{user ? "Dashboard" : "Try now"}
								</NextLink>
							</div>
						</SheetContent>
					</Sheet>
				</div>
			</nav>
		</div>
	);
}
