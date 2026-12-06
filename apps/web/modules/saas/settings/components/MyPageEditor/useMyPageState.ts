"use client";

import { getBaseUrl } from "@repo/utils/lib/base-url";
import { useSession } from "@saas/auth/hooks/use-session";
import { useConfirmationAlert } from "@saas/shared/components/ConfirmationAlertProvider";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import {
	type Block,
	type DayWindow,
	DEFAULT_DESIGN,
	type DesignData,
	HEX_COLOR,
	type LinkRow,
} from "./types";

/** Everything under this path shares one editor state (see MyPageStateProvider). */
export const MY_PAGE_BASE_PATH = "/app/settings/my-page";

interface SavedState {
	blocks: Block[];
	design: DesignData;
}

/**
 * Comparable form of the editable state — used for "unsaved changes".
 * Days switched off are dropped so on → off counts as unchanged.
 */
function snapshotOf(blocks: Block[], design: DesignData): string {
	return JSON.stringify({
		blocks: blocks.map((block) =>
			block.type === "booking"
				? {
						...block,
						data: {
							...block.data,
							days: Object.fromEntries(
								Object.entries(block.data.days).filter(
									([, window]) => Boolean(window),
								),
							),
						},
					}
				: block,
		),
		design,
	});
}

function emptyBlocks(displayName: string, username: string): Block[] {
	return [
		{
			id: "profile",
			type: "profile",
			enabled: true,
			data: { displayName, username, bio: "", avatarUrl: null },
		},
		{ id: "links", type: "links", enabled: true, data: [] },
		{
			id: "booking",
			type: "booking",
			enabled: true,
			data: { days: {}, note: "" },
		},
	];
}

function getBlock<T extends Block["type"]>(
	blocks: Block[],
	type: T,
): Extract<Block, { type: T }> {
	const block = blocks.find((b) => b.type === type);
	if (!block) {
		throw new Error(`Missing ${type} block`);
	}
	return block as Extract<Block, { type: T }>;
}

function normalizeUrl(url: string) {
	const trimmed = url.trim();
	if (!trimmed) {
		return "";
	}
	return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function useMyPageState() {
	const { user, reloadSession } = useSession();
	const username = user?.username ?? "";
	const pageUrl = `${getBaseUrl()}/u/${username}`;
	const displayUrl = pageUrl.replace(/^https?:\/\//, "");
	const hasUsername = Boolean(username);

	const profileQuery = useQuery(orpc.creatorProfiles.me.queryOptions());

	const [blocks, setBlocks] = useState<Block[]>(() =>
		emptyBlocks(user?.name ?? "", username),
	);
	const [design, setDesign] = useState<DesignData>(DEFAULT_DESIGN);
	const [saved, setSaved] = useState<SavedState | null>(null);
	const [copied, setCopied] = useState(false);
	const [loaded, setLoaded] = useState(false);
	const router = useRouter();
	const { confirm } = useConfirmationAlert();

	useEffect(() => {
		if (!profileQuery.data || loaded) {
			return;
		}
		const data = profileQuery.data;

		const days: Record<number, DayWindow> = {};
		for (const window of data.availability) {
			// API weekdays are 0=Sunday..6=Saturday; the editor's DAY_KEYS run
			// Mon..Sun, so shift Sunday (0) to the end (index 6).
			const dayIndex = window.dayOfWeek === 0 ? 6 : window.dayOfWeek - 1;
			days[dayIndex] = {
				startTime: window.startTime,
				endTime: window.endTime,
			};
		}

		const links: LinkRow[] = data.links.map((link, index) => ({
			id: `link-${index}-${link.label}`,
			type: link.type ?? "url",
			platform: link.platform ?? "website",
			label: link.label,
			url: link.url ?? "",
			enabled: link.enabled ?? true,
			featured: link.featured ?? false,
		}));

		const loadedBlocks: Block[] = [
			{
				id: "profile",
				type: "profile",
				enabled: data.enabled,
				data: {
					// The public page's name/photo default to the account's
					// (user.name/user.image) but can be overridden here —
					// data.displayName/avatarUrl only carry a value once the
					// creator has set a My-Page-specific one.
					displayName: data.displayName || user?.name || "",
					username,
					bio: data.bio,
					avatarUrl: data.avatarUrl ?? user?.image ?? null,
				},
			},
			{ id: "links", type: "links", enabled: true, data: links },
			{
				id: "booking",
				type: "booking",
				enabled: data.bookingEnabled,
				data: { days, note: "" },
			},
		];
		const loadedDesign: DesignData = {
			headerLayout: data.layout,
			buttonStyle: data.design.buttonStyle ?? "fill",
			accentColor: data.accentColor,
			// Unset colours stay automatic (as the public page renders them)
			// instead of being pinned to white/black on the next save.
			backgroundColor: data.design.backgroundColor ?? null,
			textColor: data.design.textColor ?? null,
			font: (data.design.font as DesignData["font"]) ?? "inter",
			wallpaperStyle:
				(data.design.wallpaperStyle as DesignData["wallpaperStyle"]) ??
				"fill",
			patternType:
				(data.design.patternType as DesignData["patternType"]) ??
				"noise",
			backgroundType:
				(data.design.backgroundType as DesignData["backgroundType"]) ??
				"sunset",
			wallpaperOpacity: data.design.wallpaperOpacity ?? 1,
		};
		setBlocks(loadedBlocks);
		setDesign(loadedDesign);
		setSaved({ blocks: loadedBlocks, design: loadedDesign });
		setLoaded(true);
	}, [profileQuery.data, loaded, user?.name, user?.image, username]);

	const updateBlock = (id: string, next: Partial<Block>) => {
		setBlocks((prev) =>
			prev.map((b) => (b.id === id ? ({ ...b, ...next } as Block) : b)),
		);
	};

	const onCopyLink = async () => {
		try {
			await navigator.clipboard.writeText(pageUrl);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch {
			// clipboard API unavailable — no-op
		}
	};

	const onViewLive = () => {
		window.open(pageUrl, "_blank", "noopener,noreferrer");
	};

	const updateProfileMutation = useMutation(
		orpc.creatorProfiles.update.mutationOptions(),
	);
	const updateBookingMutation = useMutation(
		orpc.creatorProfiles.updateBookingSettings.mutationOptions(),
	);
	const updateBrandingMutation = useMutation(
		orpc.creatorProfiles.updateBranding.mutationOptions(),
	);

	const isDirty = useMemo(
		() =>
			saved !== null &&
			snapshotOf(blocks, design) !==
				snapshotOf(saved.blocks, saved.design),
		[blocks, design, saved],
	);

	/** Back to the last saved version (nothing is sent to the server). */
	const discardChanges = useCallback(() => {
		if (!saved) {
			return;
		}
		setBlocks(saved.blocks);
		setDesign(saved.design);
	}, [saved]);

	/** Default design in the editor; it's only stored when the creator saves. */
	const resetDesign = () => setDesign(DEFAULT_DESIGN);

	const onSave = async (): Promise<boolean> => {
		const profileBlock = getBlock(blocks, "profile");
		const linksBlock = getBlock(blocks, "links");
		const bookingBlock = getBlock(blocks, "booking");

		// Skip rows with no label or (for real URL links) no URL yet — an
		// in-progress empty row shouldn't fail the whole save.
		const links = linksBlock.data
			.filter((link) =>
				link.type === "contact-form"
					? link.label.trim()
					: link.label.trim() && link.url.trim(),
			)
			.map((link) => ({
				label: link.label.trim(),
				url:
					link.type === "contact-form"
						? undefined
						: normalizeUrl(link.url),
				type: link.type,
				platform: link.platform,
				featured: link.featured,
				enabled: link.enabled,
			}));

		const availability = Object.entries(bookingBlock.data.days)
			.filter(
				(entry): entry is [string, NonNullable<(typeof entry)[1]>] =>
					Boolean(entry[1]),
			)
			.map(([dayIndex, window]) => ({
				// Reverse the Mon..Sun (0-6) -> Sun..Sat (0-6) shift from load.
				dayOfWeek: (Number(dayIndex) + 1) % 7,
				startTime: window.startTime,
				endTime: window.endTime,
			}));

		const invalidColor = [
			design.accentColor,
			design.backgroundColor,
			design.textColor,
		].find((color) => color !== null && !HEX_COLOR.test(color));
		if (invalidColor !== undefined) {
			toast.error(
				`"${invalidColor}" isn't a valid colour — use #RRGGBB.`,
			);
			return false;
		}
		const badDay = availability.find(
			(window) => window.startTime >= window.endTime,
		);
		if (badDay) {
			toast.error("Each booking day must end after it starts.");
			return false;
		}

		try {
			await Promise.all([
				updateProfileMutation.mutateAsync({
					displayName: profileBlock.data.displayName.trim(),
					avatarUrl: profileBlock.data.avatarUrl,
					bio: profileBlock.data.bio,
					enabled: profileBlock.enabled,
					links,
				}),
				updateBookingMutation.mutateAsync({
					bookingEnabled: bookingBlock.enabled,
					availability,
				}),
				updateBrandingMutation.mutateAsync({
					accentColor: design.accentColor,
					layout: design.headerLayout,
					design: {
						buttonStyle: design.buttonStyle,
						// Omitted = automatic on the public page.
						backgroundColor: design.backgroundColor ?? undefined,
						textColor: design.textColor ?? undefined,
						font: design.font,
						wallpaperStyle:
							design.wallpaperStyle === "image"
								? "fill"
								: design.wallpaperStyle,
						patternType: design.patternType,
						backgroundType: design.backgroundType,
						wallpaperOpacity: design.wallpaperOpacity,
					},
				}),
			]);
			setSaved({ blocks, design });
			toast.success("My Page saved");
			profileQuery.refetch();
			return true;
		} catch (error) {
			toast.error(
				error instanceof Error
					? `Couldn't save My Page: ${error.message}`
					: "Couldn't save My Page",
			);
			return false;
		}
	};

	// Closing/reloading the tab with unsaved edits: the browser's own prompt.
	useEffect(() => {
		if (!isDirty) {
			return;
		}
		const onBeforeUnload = (event: BeforeUnloadEvent) => {
			event.preventDefault();
		};
		window.addEventListener("beforeunload", onBeforeUnload);
		return () => window.removeEventListener("beforeunload", onBeforeUnload);
	}, [isDirty]);

	// In-app links out of My Page (sidebar, nav…): ask before dropping edits.
	// Links between the My Page tabs keep the shared state, so they pass.
	useEffect(() => {
		if (!isDirty) {
			return;
		}
		const onClick = (event: MouseEvent) => {
			if (
				event.defaultPrevented ||
				event.button !== 0 ||
				event.metaKey ||
				event.ctrlKey ||
				event.shiftKey ||
				event.altKey
			) {
				return;
			}
			const anchor = (event.target as Element | null)?.closest?.("a");
			if (!anchor?.href || anchor.target === "_blank") {
				return;
			}
			const url = new URL(anchor.href, window.location.href);
			if (
				url.origin !== window.location.origin ||
				url.pathname.startsWith(MY_PAGE_BASE_PATH)
			) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			const href = `${url.pathname}${url.search}${url.hash}`;
			confirm({
				title: "Leave without saving?",
				message:
					"You have unsaved changes to My Page. They'll be lost if you leave now.",
				confirmLabel: "Discard and leave",
				cancelLabel: "Keep editing",
				destructive: true,
				onConfirm: () => {
					discardChanges();
					router.push(href);
				},
			});
		};
		document.addEventListener("click", onClick, true);
		return () => document.removeEventListener("click", onClick, true);
	}, [isDirty, confirm, discardChanges, router]);

	const saving =
		updateProfileMutation.isPending ||
		updateBookingMutation.isPending ||
		updateBrandingMutation.isPending;

	return {
		blocks,
		design,
		setDesign,
		updateBlock,
		getBlock,
		isLoading: profileQuery.isLoading,
		hasUsername,
		pageUrl,
		displayUrl,
		copied,
		onCopyLink,
		onViewLive,
		onSave,
		saving,
		isDirty,
		discardChanges,
		resetDesign,
		reloadSession,
	};
}

export type MyPageState = ReturnType<typeof useMyPageState>;
