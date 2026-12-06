/** Space left under the last visible thing in an email. */
const BOTTOM_GAP = 16;

const MEDIA = new Set(["IMG", "VIDEO", "SVG", "HR", "INPUT", "BUTTON"]);

const BLANK_BACKGROUNDS = new Set([
	"transparent",
	"rgba(0, 0, 0, 0)",
	"rgb(255, 255, 255)",
]);

/**
 * The bottom edge of the last thing a reader can see: text, images, borders and
 * coloured boxes. Emails often end in hidden spacers or blank lines, which
 * `scrollHeight` counts and which would show as a large empty gap.
 */
export function visibleContentHeight(doc: Document): number {
	const view = doc.defaultView;
	const body = doc.body;
	if (!view || !body) {
		return 0;
	}

	const isHidden = (element: Element) => {
		for (
			let node: Element | null = element;
			node && node !== body;
			node = node.parentElement
		) {
			const style = view.getComputedStyle(node);
			if (style.display === "none" || style.opacity === "0") {
				return true;
			}
		}
		return view.getComputedStyle(element).visibility === "hidden";
	};

	let bottom = 0;
	const consider = (element: Element, rect: DOMRect) => {
		const edge = rect.bottom + view.scrollY;
		if (
			edge > bottom &&
			rect.width > 2 &&
			rect.height > 2 &&
			!isHidden(element)
		) {
			bottom = edge;
		}
	};

	for (const element of Array.from(body.querySelectorAll("*"))) {
		const style = view.getComputedStyle(element);
		if (
			MEDIA.has(element.tagName.toUpperCase()) ||
			style.backgroundImage !== "none" ||
			!BLANK_BACKGROUNDS.has(style.backgroundColor) ||
			Number.parseFloat(style.borderBottomWidth) > 0
		) {
			consider(element, element.getBoundingClientRect());
		}
	}

	const walker = doc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
	const range = doc.createRange();
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		// trim() also drops non-breaking spaces used as spacers.
		if (!node.parentElement || !node.textContent?.trim()) {
			continue;
		}
		range.selectNodeContents(node);
		consider(node.parentElement, range.getBoundingClientRect());
	}

	return bottom > 0 ? Math.ceil(bottom) + BOTTOM_GAP : 0;
}

/** Sizes an email frame to its visible content. */
export function fitEmailFrame(iframe: HTMLIFrameElement) {
	const doc = iframe.contentDocument;
	if (!doc?.body) {
		return;
	}
	// The frame is sized to the content, so it never scrolls vertically itself.
	doc.documentElement.style.overflowY = "hidden";
	const height =
		visibleContentHeight(doc) ||
		// Nothing detectable (for example a bare background): use the page.
		doc.body.scrollHeight;
	// Leave room for a horizontal scrollbar on wide emails.
	const scrollbar =
		doc.documentElement.scrollWidth > doc.documentElement.clientWidth
			? 17
			: 0;
	if (height > 0) {
		iframe.style.height = `${height + scrollbar}px`;
	}
}
