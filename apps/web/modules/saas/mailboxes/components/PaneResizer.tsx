"use client";

import { cn } from "@repo/ui";
import { useEffect, useState } from "react";

const STORAGE_KEY = "mailmonkey.mail.listWidth";
const DEFAULT_WIDTH = 360;
const MIN_WIDTH = 280;
const MAX_WIDTH = 900;
/** The open email never gets narrower than this. */
const MIN_READING_WIDTH = 420;
const KEY_STEP = 24;

const clamp = (width: number, container: number) =>
	Math.round(
		Math.max(
			MIN_WIDTH,
			Math.min(width, MAX_WIDTH, container - MIN_READING_WIDTH),
		),
	);

/** The message list's width, remembered between visits. */
export function useListWidth() {
	const [width, setWidth] = useState(DEFAULT_WIDTH);

	useEffect(() => {
		try {
			const stored = Number(localStorage.getItem(STORAGE_KEY));
			if (stored >= MIN_WIDTH && stored <= MAX_WIDTH) {
				setWidth(stored);
			}
		} catch {
			// Storage can be unavailable; the default width is fine.
		}
	}, []);

	const save = (next: number) => {
		setWidth(next);
		try {
			localStorage.setItem(STORAGE_KEY, String(next));
		} catch {
			// Not remembered, but still resized.
		}
	};

	return [width, save] as const;
}

/**
 * Divider between the message list and the open email. Drag it, use the arrow
 * keys, or double-click to reset.
 */
export function PaneResizer({
	width,
	onResize,
}: {
	width: number;
	onResize: (width: number) => void;
}) {
	const [dragging, setDragging] = useState(false);

	const containerWidth = (element: HTMLElement) =>
		element.parentElement?.getBoundingClientRect().width ??
		window.innerWidth;

	return (
		<>
			{/* Keeps the email frame from swallowing the drag. */}
			{dragging && (
				<div className="fixed inset-0 z-40 cursor-col-resize" />
			)}
			{/* biome-ignore lint/a11y/useSemanticElements: a resize handle, not a thematic break */}
			<div
				role="separator"
				aria-orientation="vertical"
				aria-label="Resize the message list"
				aria-valuenow={width}
				aria-valuemin={MIN_WIDTH}
				aria-valuemax={MAX_WIDTH}
				tabIndex={0}
				title="Drag to resize. Double-click to reset."
				className="group relative z-50 hidden w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center outline-none xl:flex"
				onPointerDown={(event) => {
					event.preventDefault();
					event.currentTarget.setPointerCapture(event.pointerId);
					setDragging(true);
				}}
				onPointerMove={(event) => {
					if (!dragging) {
						return;
					}
					const container = event.currentTarget.parentElement;
					const left = container?.getBoundingClientRect().left ?? 0;
					onResize(
						clamp(
							event.clientX - left,
							containerWidth(event.currentTarget),
						),
					);
				}}
				onPointerUp={() => setDragging(false)}
				onPointerCancel={() => setDragging(false)}
				onLostPointerCapture={() => setDragging(false)}
				onDoubleClick={(event) =>
					onResize(
						clamp(
							DEFAULT_WIDTH,
							containerWidth(event.currentTarget),
						),
					)
				}
				onKeyDown={(event) => {
					const step =
						event.key === "ArrowLeft"
							? -KEY_STEP
							: event.key === "ArrowRight"
								? KEY_STEP
								: 0;
					if (step) {
						event.preventDefault();
						onResize(
							clamp(
								width + step,
								containerWidth(event.currentTarget),
							),
						);
					}
				}}
			>
				<span
					className={cn(
						"absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border transition-colors group-hover:bg-primary group-focus-visible:bg-primary",
						dragging && "bg-primary",
					)}
				/>
				<span
					className={cn(
						"relative h-10 w-1.5 rounded-full border border-border bg-card shadow-sm transition-colors group-hover:border-primary group-hover:bg-primary group-focus-visible:bg-primary",
						dragging && "border-primary bg-primary",
					)}
				/>
			</div>
		</>
	);
}
