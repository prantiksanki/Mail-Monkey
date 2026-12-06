"use client";

import { cn } from "@repo/ui";
import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "mailmonkey.assistant.size";
const DEFAULT_SIZE = { width: 400, height: 640 };
const MIN_WIDTH = 340;
const MIN_HEIGHT = 420;
const MAX_WIDTH = 960;
const KEY_STEP = 24;

type Size = typeof DEFAULT_SIZE;

/** The largest panel that fits: it sits above the launcher at the right. */
const limits = () => ({
	width: Math.min(MAX_WIDTH, window.innerWidth - 48),
	height: window.innerHeight - 128,
});

const clamp = ({ width, height }: Size): Size => {
	const max = limits();
	return {
		width: Math.round(
			Math.min(Math.max(width, MIN_WIDTH), Math.max(max.width, 280)),
		),
		height: Math.round(
			Math.min(Math.max(height, MIN_HEIGHT), Math.max(max.height, 320)),
		),
	};
};

/** The assistant panel's size, remembered between visits. */
export function usePanelSize() {
	const [size, setSize] = useState<Size>(DEFAULT_SIZE);
	// What to go back to after "expand".
	const before = useRef<Size>(DEFAULT_SIZE);

	useEffect(() => {
		let stored = DEFAULT_SIZE;
		try {
			const saved = JSON.parse(
				localStorage.getItem(STORAGE_KEY) ?? "null",
			);
			if (saved?.width && saved?.height) {
				stored = saved;
			}
		} catch {
			// Storage can be unavailable; the default size is fine.
		}
		setSize(clamp(stored));
		const onResize = () => setSize((current) => clamp(current));
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);

	const resize = (next: Size) => {
		const fitted = clamp(next);
		setSize(fitted);
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(fitted));
		} catch {
			// Not remembered, but still resized.
		}
	};

	const isExpanded =
		typeof window !== "undefined" &&
		size.height >= limits().height &&
		size.width >= Math.min(720, limits().width);

	const toggleExpanded = () => {
		if (isExpanded) {
			resize(before.current);
			return;
		}
		before.current = size;
		resize({ width: 720, height: limits().height });
	};

	return { size, resize, isExpanded, toggleExpanded };
}

const HANDLES = [
	{
		id: "left",
		label: "Resize width",
		x: true,
		y: false,
		className: "top-6 bottom-6 left-0 w-2 cursor-ew-resize",
	},
	{
		id: "top",
		label: "Resize height",
		x: false,
		y: true,
		className: "top-0 right-6 left-6 h-2 cursor-ns-resize",
	},
	{
		id: "corner",
		label: "Resize panel",
		x: true,
		y: true,
		className: "top-0 left-0 size-5 cursor-nwse-resize",
	},
] as const;

/**
 * Drag handles on the panel's free edges. The panel is anchored bottom right,
 * so dragging left or up makes it larger. Arrow keys work too.
 */
export function PanelResizeHandles({
	size,
	onResize,
}: {
	size: Size;
	onResize: (size: Size) => void;
}) {
	const start = useRef<
		(Size & { pointerX: number; pointerY: number }) | null
	>(null);

	return (
		<>
			{HANDLES.map((handle) => (
				<button
					key={handle.id}
					type="button"
					aria-label={handle.label}
					title="Drag to resize. Double-click to reset."
					className={cn(
						"group absolute z-20 touch-none select-none outline-none",
						handle.className,
					)}
					onPointerDown={(event) => {
						event.preventDefault();
						event.currentTarget.setPointerCapture(event.pointerId);
						start.current = {
							...size,
							pointerX: event.clientX,
							pointerY: event.clientY,
						};
					}}
					onPointerMove={(event) => {
						const from = start.current;
						if (!from) {
							return;
						}
						onResize({
							width: handle.x
								? from.width + from.pointerX - event.clientX
								: from.width,
							height: handle.y
								? from.height + from.pointerY - event.clientY
								: from.height,
						});
					}}
					onPointerUp={() => {
						start.current = null;
					}}
					onLostPointerCapture={() => {
						start.current = null;
					}}
					onDoubleClick={() => onResize(DEFAULT_SIZE)}
					onKeyDown={(event) => {
						const width =
							event.key === "ArrowLeft"
								? KEY_STEP
								: event.key === "ArrowRight"
									? -KEY_STEP
									: 0;
						const height =
							event.key === "ArrowUp"
								? KEY_STEP
								: event.key === "ArrowDown"
									? -KEY_STEP
									: 0;
						if ((handle.x && width) || (handle.y && height)) {
							event.preventDefault();
							onResize({
								width: size.width + (handle.x ? width : 0),
								height: size.height + (handle.y ? height : 0),
							});
						}
					}}
				>
					{/* A small grip in the corner shows the panel can grow. */}
					{handle.id === "corner" && (
						<span className="absolute top-1.5 left-1.5 size-2.5 rounded-tl-md border-muted-foreground/50 border-t-2 border-l-2 group-hover:border-primary group-focus-visible:border-primary" />
					)}
				</button>
			))}
		</>
	);
}
