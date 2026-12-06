"use client";

import { useAnalytics } from "@analytics";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

interface TestimonialAnalyticsProps {
	children: ReactNode;
}

// Engagement-level GA4 events for the Product Hunt testimonials section.
// Client-side (not trackServerEvent) since these are anonymous marketing
// visitors with no account to attach a server-side event to - scrolling past
// the section or clicking out to Product Hunt.
export function TestimonialAnalytics({ children }: TestimonialAnalyticsProps) {
	const { trackEvent } = useAnalytics();
	const containerRef = useRef<HTMLDivElement>(null);
	const hasFiredView = useRef(false);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) {
			return;
		}

		const observer = new IntersectionObserver(
			([entry]) => {
				if (entry.isIntersecting && !hasFiredView.current) {
					hasFiredView.current = true;
					trackEvent("testimonials_viewed");
					observer.disconnect();
				}
			},
			{ threshold: 0.5 },
		);
		observer.observe(el);

		return () => observer.disconnect();
	}, [trackEvent]);

	useEffect(() => {
		const el = containerRef.current;
		if (!el) {
			return;
		}

		// Delegated listener: the actual interactive elements are the <a>
		// tags rendered as children, which are already keyboard-accessible
		// on their own. This just observes their (bubbled) click.
		const handleClick = (event: MouseEvent) => {
			const link = (event.target as HTMLElement).closest(
				"a[data-testimonial-action]",
			);
			if (!(link instanceof HTMLAnchorElement)) {
				return;
			}

			const action = link.dataset.testimonialAction;
			if (action === "leave-review") {
				trackEvent("testimonial_leave_review_clicked");
			} else if (action === "full-review") {
				trackEvent("testimonial_review_clicked", {
					reviewer: link.dataset.testimonialReviewer,
				});
			}
		};

		el.addEventListener("click", handleClick);
		return () => el.removeEventListener("click", handleClick);
	}, [trackEvent]);

	return <div ref={containerRef}>{children}</div>;
}
