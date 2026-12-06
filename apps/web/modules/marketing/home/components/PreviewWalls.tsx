import { HeroPreviewWalls } from "@repo/ui/components/hero-preview-walls";
import { Google_Sans } from "next/font/google";

const sans = Google_Sans({
	weight: ["400", "500", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

const highlight = "font-medium text-[#6a14c4]";

const CARDS = [
	{
		id: 0,
		name: "AI sorting and labels",
		designation: "Nothing important gets missed",
		content: (
			<p>
				Mail Monkey reads each incoming email and gives it a label,
				across{" "}
				<span className={highlight}>Gmail, Outlook and Zoho Mail</span>.
				Client requests, brand deals and investor replies are picked
				out, so newsletters and receipts stop burying them.
			</p>
		),
		image: "/images/integration-mockups/mockup-4.png",
	},
	{
		id: 1,
		name: "Rules that act for you",
		designation: "Less manual sorting",
		content: (
			<p>
				Combine plain conditions, such as sender or subject, with{" "}
				<span className={highlight}>AI conditions</span> that understand
				what a message is about. When a rule matches, it can label,
				forward or reply, so routine mail is handled the same way every
				time.
			</p>
		),
		image: "/images/integration-mockups/mockup-3.png",
	},
	{
		id: 2,
		name: "Replies, drafted",
		designation: "You stay in control of what goes out",
		content: (
			<p>
				For messages that need an answer, you get{" "}
				<span className={highlight}>ready-to-edit drafts</span>. Adjust
				the wording or the tone, or speak your reply and let Mail Monkey
				turn it into a clean email.
			</p>
		),
		image: "/images/integration-mockups/mockup-5.png",
	},
];

export function PreviewWalls() {
	return (
		<HeroPreviewWalls
			className={sans.className}
			badge="Your AI email assistant"
			title="An inbox that does the sorting for you"
			description="Mail Monkey finds what needs you, files the rest, and drafts the replies."
			backgroundImage="/images/preview-walls/background.jpg"
			backgroundAlt=""
			cards={CARDS}
		/>
	);
}
