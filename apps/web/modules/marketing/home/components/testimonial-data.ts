type TestimonialPlatform = "Early user" | "Beta tester";

export interface TestimonialItem {
	id: string;
	reviewer: string;
	platform: TestimonialPlatform;
	highlight: string;
	quote: string;
	name: string;
	initials: string;
	avatarUrl?: string;
	reviewUrl: string;
}

// DEMO CONTENT: placeholder comments with fictional names, shown until real
// Mail Monkey reviews exist. Replace these with real, unedited reviews (and
// real links) before launch - never present invented quotes as genuine.
export const testimonials: TestimonialItem[] = [
	{
		id: "demo-riya",
		reviewer: "demo_riya",
		platform: "Early user",
		highlight: "Helps streamline the entire workflow",
		quote: "I particularly liked the AI-powered email prioritization, automatic labeling, and auto-draft features, which make handling emails much easier. The ability to manage Gmail, Outlook, and Zoho Mail is also really useful.",
		name: "Riya Sharma",
		initials: "RS",
		reviewUrl: "#",
	},
	{
		id: "demo-daniel",
		reviewer: "demo_daniel",
		platform: "Early user",
		highlight: "All my communication channels in one area",
		quote: "My favorite feature is the ability to see all my communication channels in one area, followed by the dictation feature. I'm satisfied.",
		name: "Daniel K.",
		initials: "DK",
		reviewUrl: "#",
	},
	{
		id: "demo-meera",
		reviewer: "demo_meera",
		platform: "Beta tester",
		highlight: "Great product thinking",
		quote: "This is a genuinely useful AI workflow because it solves a real everyday friction instead of adding complexity for its own sake. Voice-first drafting, tone control, and support for Gmail, Outlook, and Zoho make the value immediately clear.",
		name: "Meera Iyer",
		initials: "MI",
		reviewUrl: "#",
	},
];
