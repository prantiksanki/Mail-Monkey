/** Runs `callback` once the element first comes near the viewport. */
export function deferUntilVisible(element: Element, callback: () => void) {
	if (typeof IntersectionObserver === "undefined") {
		callback();
		return () => {};
	}
	const observer = new IntersectionObserver(
		(entries) => {
			if (entries.some((entry) => entry.isIntersecting)) {
				observer.disconnect();
				callback();
			}
		},
		{ rootMargin: "200px" },
	);
	observer.observe(element);
	return () => observer.disconnect();
}

/**
 * Tells the render loop when to skip work: off screen or in a hidden tab it
 * pauses, and it slows down for small devices and reduced-motion visitors.
 */
export function attachGpuGate(element: Element) {
	const reducedMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	const lowPower = (navigator.hardwareConcurrency ?? 8) <= 4;
	const state = { paused: false, lowPower };
	let onScreen = true;

	const update = () => {
		state.paused = !onScreen || document.hidden;
	};
	const observer = new IntersectionObserver(([entry]) => {
		onScreen = entry?.isIntersecting ?? true;
		update();
	});
	observer.observe(element);
	document.addEventListener("visibilitychange", update);

	return {
		state,
		/** Minimum gap between frames; 0 means every frame. */
		frameMs: reducedMotion ? 500 : lowPower ? 33 : 0,
		dispose: () => {
			observer.disconnect();
			document.removeEventListener("visibilitychange", update);
		},
	};
}
