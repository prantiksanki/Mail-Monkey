"use client";

import { cn } from "@repo/ui";
import { AiAssistantWidget } from "@saas/ai-assistant/components/AiAssistantWidget";
import { SelectedMailboxProvider } from "@saas/mailboxes/lib/selected-mailbox-context";
import { NavBar } from "@saas/shared/components/NavBar";
import { usePathname } from "next/navigation";
import type { PropsWithChildren } from "react";
import { config } from "@/config";
import { SidebarProvider, useSidebar } from "../lib/sidebar-context";
import { hasSubPages } from "../lib/sidebar-sections";

function AppContent({ children }: PropsWithChildren) {
	const { useSidebarLayout } = config.saas;
	const { isCollapsed } = useSidebar();
	const hasPanel = hasSubPages(usePathname());
	// Content only makes room for the second sidebar when it is showing.
	const railOnly = isCollapsed || !hasPanel;

	return (
		<div className="bg-background h-screen overflow-hidden">
			<NavBar />
			<div
				className={cn("flex h-screen", {
					"md:ml-[var(--sidebar-width-collapsed)]":
						useSidebarLayout && railOnly,
					"md:ml-[var(--sidebar-width)]":
						useSidebarLayout && !railOnly,
				})}
			>
				{/* Mobile top-bar offset */}
				<main className="relative flex-1 min-w-0 w-0 bg-background overflow-hidden mt-14 md:mt-0">
					<div className="h-full overflow-auto px-4 py-6 md:p-8">
						{children}
					</div>
				</main>
			</div>
			{/* Global inbox assistant — available on every authenticated screen. */}
			<AiAssistantWidget />
		</div>
	);
}

export function AppWrapper({ children }: PropsWithChildren) {
	return (
		<SidebarProvider>
			<SelectedMailboxProvider>
				<AppContent>{children}</AppContent>
			</SelectedMailboxProvider>
		</SidebarProvider>
	);
}
