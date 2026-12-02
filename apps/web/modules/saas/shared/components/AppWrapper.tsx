"use client";

import { cn } from "@repo/ui";
import { AiAssistantWidget } from "@saas/ai-assistant/components/AiAssistantWidget";
import { SelectedMailboxProvider } from "@saas/mailboxes/lib/selected-mailbox-context";
import { BottomNav } from "@saas/shared/components/BottomNav";
import { usePathname } from "next/navigation";
import type { PropsWithChildren } from "react";
import { SidebarProvider } from "../lib/sidebar-context";

/** Routes that draw edge to edge and manage their own scrolling. */
function isFullBleed(pathname: string) {
	return (
		/^\/app\/chats\/[^/]+/.test(pathname) ||
		pathname.startsWith("/app/voice")
	);
}

function AppContent({ children }: PropsWithChildren) {
	const pathname = usePathname();
	const fullBleed = isFullBleed(pathname);
	// The voice assistant is a dedicated full-screen experience.
	const showNav = !pathname.startsWith("/app/voice");

	return (
		<div className="flex h-dvh flex-col overflow-hidden bg-background">
			<main className="relative min-h-0 flex-1 overflow-hidden">
				<div
					className={cn(
						"h-full",
						fullBleed
							? "overflow-hidden"
							: "overflow-auto px-4 py-6 md:p-8",
					)}
				>
					{children}
				</div>
			</main>
			{showNav && <BottomNav />}
			{/* Global inbox assistant — hidden where the bottom of the screen is a composer, and on the chat list (its corner holds the New chat button). */}
			{!fullBleed && pathname !== "/app/chats" && <AiAssistantWidget />}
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
