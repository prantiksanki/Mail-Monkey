"use client";

import DitheredFooter, {
	type FooterColumn,
} from "@repo/ui/components/dithered-footer";
import { orpcClient } from "@shared/lib/orpc-client";

import { config } from "@/config";

import {
	InstagramIcon,
	TwitterXAltIcon,
	YoutubeIcon,
} from "./icons/social-icons";

const SUPPORT_EMAIL = "support@mailmonkey.app";

const columns: FooterColumn[] = [
	// Links with href "#" are placeholders: their pages are not built yet.
	{
		title: "Product",
		links: [
			{ label: "Zoom Integration", href: "#" },
			{ label: "Telegram Integration", href: "#" },
			{ label: "Subscription Finder", href: "#" },
			{ label: "How to connect MCP", href: "#" },
		],
	},
	{
		title: "Company",
		links: [{ label: "Contact Us", href: "/contact" }],
	},
	{
		title: "Support",
		links: [{ label: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` }],
	},
];

const socials = [
	{
		label: "Twitter (X)",
		href: "https://x.com/mailmonkey",
		icon: <TwitterXAltIcon size={16} />,
	},
	{
		label: "Instagram",
		href: "https://instagram.com",
		icon: <InstagramIcon size={16} />,
	},
	{
		label: "YouTube",
		href: "https://www.youtube.com/@mailmonkey",
		icon: <YoutubeIcon size={16} />,
	},
];

const legal = [
	{ label: "Privacy", href: "/legal/privacy-policy" },
	{ label: "Terms", href: "/legal/terms" },
	{ label: "Cookies", href: "/legal/cookie-policy" },
	// Opens the Enzuzo preference center; also the CCPA opt-out entry point.
	{ label: "Cookie Preferences", href: "#manage_cookies" },
];

export function Footer() {
	return (
		<DitheredFooter
			brand={config.appName}
			tagline="Empowering businesses with intelligent email solutions, designed for the future of work."
			columns={columns}
			socials={socials}
			legal={legal}
			copyright="Copyright © 2026 Mail Monkey. All rights reserved."
			accent="#6a14c4"
			onSubscribe={async (email) => {
				await orpcClient.newsletter.subscribe({ email });
			}}
			successMessage="Thanks. Check your inbox."
		/>
	);
}
