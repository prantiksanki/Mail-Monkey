import { cn } from "../lib";

/**
 * "Almoayyed" gradient background (21st.dev Gradient Builder export).
 * Fills its parent: place it inside a `relative` box with a height.
 * Pure CSS/SVG, no dependencies.
 */
export function GradientBackground({ className }: { className?: string }) {
	return (
		<div
			aria-hidden="true"
			className={cn("relative size-full overflow-hidden", className)}
			style={{ containerType: "size" }}
		>
			<div
				style={{
					position: "absolute",
					inset: 0,
					backgroundColor: "#D7D5D5",
					backgroundImage:
						"url(\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.280'/></svg>\"), radial-gradient(circle at 66.94% 46.43%, rgba(215, 213, 213, 1) 0%, rgba(215, 213, 213, 0.844) 19.02%, rgba(215, 213, 213, 0.5) 38.05%, rgba(215, 213, 213, 0.156) 57.07%, rgba(215, 213, 213, 0) 76.1%), radial-gradient(circle at 34.69% 66.31%, rgba(49, 5, 39, 1) 0%, rgba(49, 5, 39, 0.844) 12.73%, rgba(49, 5, 39, 0.5) 25.45%, rgba(49, 5, 39, 0.156) 38.18%, rgba(49, 5, 39, 0) 50.9%), radial-gradient(circle at 48.93% 19.32%, rgba(57, 5, 31, 1) 0%, rgba(57, 5, 31, 0.844) 16.75%, rgba(57, 5, 31, 0.5) 33.5%, rgba(57, 5, 31, 0.156) 50.25%, rgba(57, 5, 31, 0) 67%), radial-gradient(circle at 80.23% 87.54%, rgba(255, 255, 255, 1) 0%, rgba(255, 255, 255, 0.844) 10.28%, rgba(255, 255, 255, 0.5) 20.55%, rgba(255, 255, 255, 0.156) 30.83%, rgba(255, 255, 255, 0) 41.1%)",
					backgroundSize: "120px 120px, auto, auto, auto, auto",
					backgroundBlendMode:
						"overlay, normal, normal, normal, normal",
				}}
			/>
			<svg
				aria-hidden="true"
				className="absolute inset-0 size-full"
				style={{ opacity: 0.28, mixBlendMode: "overlay" }}
			>
				<filter id="grain-dc893a4f">
					<feTurbulence
						type="fractalNoise"
						baseFrequency="0.8"
						numOctaves="2"
						stitchTiles="stitch"
					/>
					<feColorMatrix type="saturate" values="0" />
				</filter>
				<rect
					width="100%"
					height="100%"
					filter="url(#grain-dc893a4f)"
				/>
			</svg>
		</div>
	);
}
