"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "../lib";

/*
 * The dotted globe from the "ai thinking orb" component: rings of dots on a
 * turning sphere, with a point of light that travels across them.
 */
const RINGS = 16;
const TAU = Math.PI * 2;
const TILT_COS = Math.cos(0.35);
const TILT_SIN = Math.sin(0.35);

const DOTS = (() => {
	const dots: { x: number; y: number; z: number }[] = [];
	for (let ring = 0; ring < RINGS; ring++) {
		const y = 1 - ((ring + 0.5) / RINGS) * 2;
		const radius = Math.sqrt(1 - y * y);
		const count = Math.max(4, Math.round(30 * radius));
		for (let i = 0; i < count; i++) {
			const angle = (i / count) * TAU + ring * 0.35;
			dots.push({
				x: Math.cos(angle) * radius,
				y,
				z: Math.sin(angle) * radius,
			});
		}
	}
	return dots;
})();

function drawGlobe(
	context: CanvasRenderingContext2D,
	size: number,
	time: number,
) {
	context.clearRect(0, 0, size, size);
	const centre = size / 2;
	const radius = size * 0.4;
	const yaw = time * 0.9;
	const cos = Math.cos(yaw);
	const sin = Math.sin(yaw);
	// The light wanders over the surface.
	const a = time * 1.4;
	const b = Math.sin(time * 0.7) * 0.9;
	const light = [
		Math.cos(b) * Math.cos(a),
		Math.sin(b),
		Math.cos(b) * Math.sin(a),
	];

	// Back half first, so nearer dots sit on top.
	for (const front of [false, true]) {
		for (const dot of DOTS) {
			const x = dot.x * cos + dot.z * sin;
			const z0 = -dot.x * sin + dot.z * cos;
			const y = dot.y * TILT_COS - z0 * TILT_SIN;
			const z = dot.y * TILT_SIN + z0 * TILT_COS;
			const depth = (z + 1) / 2;
			if (depth >= 0.5 !== front) {
				continue;
			}
			const perspective = 2.8 / (2.8 - z);
			const facing =
				dot.x * (light[0] ?? 0) +
				dot.y * (light[1] ?? 0) +
				dot.z * (light[2] ?? 0);
			const glow = Math.max(0, (facing - 0.55) / 0.45) ** 2;
			const alpha = Math.min(1, 0.12 + 0.4 * depth * depth + 0.7 * glow);
			context.fillStyle = `rgba(${235 - glow * 60},${235 - glow * 80},255,${alpha.toFixed(3)})`;
			context.beginPath();
			context.arc(
				centre + x * radius * perspective,
				centre - y * radius * perspective,
				size *
					(0.008 * (0.45 + 0.75 * depth) * perspective +
						0.006 * glow),
				0,
				TAU,
			);
			context.fill();
		}
	}
}

/** A turning globe of dots on a dark disc. Still when motion is reduced. */
export function ThinkingOrb({
	size = 56,
	className,
}: {
	size?: number;
	className?: string;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const context = canvas?.getContext("2d");
		if (!canvas || !context) {
			return;
		}
		const ratio = Math.min(2, window.devicePixelRatio || 1);
		canvas.width = Math.round(size * ratio);
		canvas.height = Math.round(size * ratio);
		context.setTransform(ratio, 0, 0, ratio, 0, 0);

		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			drawGlobe(context, size, 1.2);
			return;
		}
		let frame = 0;
		const tick = (now: number) => {
			drawGlobe(context, size, now / 1000);
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [size]);

	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 items-center justify-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#3b2a6b,#0d0a1c_70%)]",
				className,
			)}
			style={{ width: size, height: size }}
		>
			<canvas ref={canvasRef} style={{ width: size, height: size }} />
		</span>
	);
}

const STEPS = ["Thinking", "Searching", "Analyzing", "Composing"];

/** The globe with the step it is on, shown while a reply is being written. */
export function ThinkingStatus() {
	const [step, setStep] = useState(0);

	useEffect(() => {
		const timer = setInterval(
			() => setStep((current) => (current + 1) % STEPS.length),
			1150,
		);
		return () => clearInterval(timer);
	}, []);

	return (
		<output className="flex items-center gap-3">
			<ThinkingOrb size={44} />
			<span className="animate-pulse font-medium text-muted-foreground text-sm">
				{STEPS[step]}…
			</span>
		</output>
	);
}
