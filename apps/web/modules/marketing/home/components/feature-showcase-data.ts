/** What the white card over the video shows for a step. */
export type FeatureVisual =
	| {
			type: "tools";
			heading: string;
			tools: { name: string; icon: string; status: string }[];
	  }
	| {
			type: "inbox";
			heading: string;
			rows: { from: string; subject: string; label: string }[];
	  }
	| { type: "rule"; trigger: string; when: string[]; actions: string[] }
	| { type: "draft"; to: string; subject: string; body: string; note: string }
	| {
			type: "agenda";
			heading: string;
			items: { when: string; what: string; tag: string }[];
	  }
	| {
			type: "chat";
			channel: string;
			messages: { mine: boolean; text: string }[];
	  };

export interface Feature {
	id: string;
	name: string;
	/** Full page about this feature, if there is one */
	href?: string;
	headline: string;
	video: string;
	steps: { title: string; body: string; visual: FeatureVisual }[];
}

export const FEATURES: Feature[] = [
	{
		id: "integrations",
		name: "Integrations",
		href: "/features/every-integration",
		headline: "Every tool, one place. All connected, all in sync.",
		video: "/images/features/violet-ripple.mp4",
		steps: [
			{
				title: "One place for every signal",
				body: "Email, chat and meetings come together in Mail Monkey, so there is no more app hopping.",
				visual: {
					type: "tools",
					heading: "Your connected tools",
					tools: [
						{
							name: "Gmail",
							icon: "/images/gmail-logo.png",
							status: "Connected",
						},
						{
							name: "Outlook",
							icon: "/images/outlook-logo.png",
							status: "Connected",
						},
						{
							name: "Zoho",
							icon: "/images/zoho-logo.svg",
							status: "Connected",
						},
						{
							name: "Telegram",
							icon: "/images/telegram-logo.svg",
							status: "Connected",
						},
						{
							name: "WhatsApp",
							icon: "/images/whatsapp-logo.svg",
							status: "Connected",
						},
						{
							name: "Google Meet",
							icon: "/images/googlemeet-logo.svg",
							status: "Connected",
						},
						{
							name: "Zoom",
							icon: "/images/zoom-mark.svg",
							status: "Connected",
						},
						{
							name: "Calendar",
							icon: "/images/google-calendar-logo.svg",
							status: "Connected",
						},
						{
							name: "Slack",
							icon: "/images/slack-logo.svg",
							status: "Soon",
						},
					],
				},
			},
			{
				title: "Context stays attached",
				body: "Every item keeps its source, sender and thread, so you always know exactly where it came from.",
				visual: {
					type: "inbox",
					heading: "Everything, with its source",
					rows: [
						{
							from: "Priya Nair",
							subject: "Revised scope for phase two",
							label: "Gmail",
						},
						{
							from: "Daniel Cho",
							subject: "Can we move to 4pm?",
							label: "WhatsApp",
						},
						{
							from: "Project review",
							subject: "Starts in 10 minutes",
							label: "Meet",
						},
						{
							from: "Mia Torres",
							subject: "Pricing for a team of 12",
							label: "Outlook",
						},
					],
				},
			},
			{
				title: "Add tools as you grow",
				body: "New integrations connect the same way: one authorisation screen, no engineering required.",
				visual: {
					type: "tools",
					heading: "Add a tool",
					tools: [
						{
							name: "WhatsApp",
							icon: "/images/whatsapp-logo.svg",
							status: "Connected",
						},
						{
							name: "Google Meet",
							icon: "/images/googlemeet-logo.svg",
							status: "Connected",
						},
						{
							name: "Zoom",
							icon: "/images/zoom-mark.svg",
							status: "Connected",
						},
						{
							name: "Calendar",
							icon: "/images/google-calendar-logo.svg",
							status: "Connected",
						},
						{
							name: "Slack",
							icon: "/images/slack-logo.svg",
							status: "Soon",
						},
					],
				},
			},
		],
	},
	{
		id: "transformed",
		name: "Inbox, transformed",
		href: "/features/inbox-transformed",
		headline: "From chaos to calm, automatically.",
		video: "/images/features/tidal-glass.mp4",
		steps: [
			{
				title: "Fewer unread emails",
				body: "Rules clear the noise automatically, so what is left in your inbox actually needs your attention.",
				visual: {
					type: "inbox",
					heading: "Left for you today",
					rows: [
						{
							from: "Priya Nair",
							subject: "Can you confirm the date?",
							label: "Reply",
						},
						{
							from: "Daniel Cho",
							subject: "Term sheet questions",
							label: "Reply",
						},
						{
							from: "Tax Office",
							subject: "Response required by Friday",
							label: "Urgent",
						},
					],
				},
			},
			{
				title: "No more tab-switching",
				body: "Every account you connect shows up in the same calm view.",
				visual: {
					type: "inbox",
					heading: "All inboxes",
					rows: [
						{
							from: "Priya Nair",
							subject: "Revised scope for phase two",
							label: "Work",
						},
						{
							from: "Mum",
							subject: "Dinner on Sunday?",
							label: "Personal",
						},
						{
							from: "Orbit Labs",
							subject: "Sponsorship for your next video",
							label: "Side project",
						},
						{
							from: "Mia Torres",
							subject: "Pricing for a team of 12",
							label: "Work",
						},
					],
				},
			},
			{
				title: "Nothing falls through",
				body: "Auto-filed mail is still searchable and labeled, not lost. It is just out of your way until you need it.",
				visual: {
					type: "inbox",
					heading: "Search: receipt",
					rows: [
						{
							from: "Shop Mail",
							subject: "Your receipt is ready",
							label: "Receipt",
						},
						{
							from: "Hosting",
							subject: "Receipt for October",
							label: "Receipt",
						},
						{
							from: "Rail Tickets",
							subject: "Your booking receipt",
							label: "Receipt",
						},
					],
				},
			},
		],
	},
	{
		id: "intelligence",
		name: "Email intelligence",
		href: "/features/email-intelligence",
		headline: "Reads your mail the way you do.",
		video: "/images/features/violet-folds.mp4",
		steps: [
			{
				title: "Every email gets a label",
				body: "Mail Monkey reads incoming mail and labels it by what it is, across Gmail, Outlook and Zoho Mail, so you scan labels instead of subject lines.",
				visual: {
					type: "inbox",
					heading: "Inbox, sorted",
					rows: [
						{
							from: "Priya Nair",
							subject: "Revised scope for phase two",
							label: "Client",
						},
						{
							from: "Orbit Labs",
							subject: "Sponsorship for your next video",
							label: "Brand deal",
						},
						{
							from: "Daniel Cho",
							subject: "Following up on our call",
							label: "Investor",
						},
						{
							from: "Weekly Digest",
							subject: "10 links worth your time",
							label: "Newsletter",
						},
					],
				},
			},
			{
				title: "Important mail comes first",
				body: "Client requests, investor replies and time-sensitive notices are picked out, so they are not buried under receipts and promotions.",
				visual: {
					type: "inbox",
					heading: "Needs your attention",
					rows: [
						{
							from: "Tax Office",
							subject: "Response required by Friday",
							label: "Urgent",
						},
						{
							from: "Priya Nair",
							subject: "Can you confirm the date?",
							label: "Reply",
						},
						{
							from: "Daniel Cho",
							subject: "Term sheet questions",
							label: "Reply",
						},
						{
							from: "Mia Torres",
							subject: "Pricing for a team of 12",
							label: "Lead",
						},
					],
				},
			},
			{
				title: "The noise moves aside",
				body: "Newsletters, cold outreach and alerts are filed out of the way. They stay searchable and labeled for when you want them.",
				visual: {
					type: "inbox",
					heading: "Filed for later",
					rows: [
						{
							from: "Weekly Digest",
							subject: "10 links worth your time",
							label: "Newsletter",
						},
						{
							from: "Shop Mail",
							subject: "Your receipt is ready",
							label: "Receipt",
						},
						{
							from: "Unknown sender",
							subject: "Quick question about growth",
							label: "Cold mail",
						},
						{
							from: "Social alerts",
							subject: "You have 4 new mentions",
							label: "Alert",
						},
					],
				},
			},
		],
	},
	{
		id: "archiving",
		name: "Smart archiving",
		href: "/features/smart-archiving",
		headline: "Archives everything. Misses nothing.",
		video: "/images/features/prismatic-glass.mp4",
		steps: [
			{
				title: "Newsletters, handled",
				body: "Subscriptions are archived automatically, so they never pile up in your primary view.",
				visual: {
					type: "inbox",
					heading: "Archived newsletters",
					rows: [
						{
							from: "Weekly Digest",
							subject: "10 links worth your time",
							label: "Archived",
						},
						{
							from: "Design Notes",
							subject: "This month in type",
							label: "Archived",
						},
						{
							from: "Founder Letter",
							subject: "What we learned",
							label: "Archived",
						},
						{
							from: "Product Weekly",
							subject: "New launches",
							label: "Archived",
						},
					],
				},
			},
			{
				title: "Receipts, labeled",
				body: "Purchase and payment emails are tagged and filed under Finance without you lifting a finger.",
				visual: {
					type: "inbox",
					heading: "Finance",
					rows: [
						{
							from: "Shop Mail",
							subject: "Your receipt is ready",
							label: "Finance",
						},
						{
							from: "Hosting",
							subject: "Receipt for October",
							label: "Finance",
						},
						{
							from: "Bank",
							subject: "Your statement is available",
							label: "Finance",
						},
					],
				},
			},
			{
				title: "Updates, out of the way",
				body: "Delivery notifications and cold outreach are filed once they need nothing from you. Nothing is deleted.",
				visual: {
					type: "inbox",
					heading: "Filed away",
					rows: [
						{
							from: "Courier",
							subject: "Your parcel was delivered",
							label: "Shipping",
						},
						{
							from: "Unknown sender",
							subject: "Quick question about growth",
							label: "Cold mail",
						},
						{
							from: "Courier",
							subject: "Out for delivery",
							label: "Shipping",
						},
					],
				},
			},
		],
	},
	{
		id: "accounts",
		name: "Multi-account",
		href: "/features/multi-account",
		headline: "Every account, one place. No more juggling tabs.",
		video: "/images/features/spectral-flutes.mp4",
		steps: [
			{
				title: "Unified inbox",
				body: "All your accounts in one stream. Switch views or see everything together.",
				visual: {
					type: "tools",
					heading: "Your accounts",
					tools: [
						{
							name: "Work",
							icon: "/images/gmail-logo.png",
							status: "Connected",
						},
						{
							name: "Clients",
							icon: "/images/outlook-logo.png",
							status: "Connected",
						},
						{
							name: "Side project",
							icon: "/images/zoho-logo.svg",
							status: "Connected",
						},
					],
				},
			},
			{
				title: "Per-account rules",
				body: "Set different rules for each account, so your work inbox behaves differently from your personal one.",
				visual: {
					type: "rule",
					trigger: "Only for the work inbox",
					when: ["The sender is a client"],
					actions: [
						"Label it Client",
						"Add it to today’s digest",
						"Remind me if unanswered",
					],
				},
			},
			{
				title: "Secure connections",
				body: "OAuth only. Mail Monkey never stores your email password, and you can revoke access at any time.",
				visual: {
					type: "agenda",
					heading: "Account access",
					items: [
						{
							when: "OAuth",
							what: "Signed in with your provider",
							tag: "Secure",
						},
						{
							when: "Never",
							what: "Your password is not stored",
							tag: "Private",
						},
						{
							when: "Anytime",
							what: "Revoke access",
							tag: "Your call",
						},
					],
				},
			},
		],
	},
	{
		id: "rules",
		name: "Rules",
		headline: "Set a rule once and let routine mail handle itself.",
		video: "/images/features/emerald-ripple.mp4",
		steps: [
			{
				title: "Describe when it should run",
				body: "Start from plain conditions such as sender or subject, then add AI conditions that look at what the message is actually about.",
				visual: {
					type: "rule",
					trigger: "When a new invoice arrives",
					when: [
						"Subject contains “Invoice”",
						"The email asks for a payment",
						"The sender is a known vendor",
					],
					actions: [
						"Label it Finance",
						"Forward it to accounts",
						"Add the due date to reminders",
					],
				},
			},
			{
				title: "Choose what happens next",
				body: "A matching rule can label, forward or reply, so the same kind of email is treated the same way every time.",
				visual: {
					type: "rule",
					trigger: "When a new lead writes in",
					when: ["The email asks about pricing"],
					actions: [
						"Label it Lead",
						"Forward to the sales inbox",
						"Send an acknowledgement",
					],
				},
			},
			{
				title: "It keeps running",
				body: "Rules apply as mail arrives, which means fewer unread messages and less manual sorting each morning.",
				visual: {
					type: "inbox",
					heading: "Handled by your rules",
					rows: [
						{
							from: "Acme Supplies",
							subject: "Invoice for October",
							label: "Finance",
						},
						{
							from: "Mia Torres",
							subject: "Pricing for a team of 12",
							label: "Lead",
						},
						{
							from: "Shop Mail",
							subject: "Your receipt is ready",
							label: "Receipt",
						},
						{
							from: "Daniel Cho",
							subject: "Intro to our partner",
							label: "Investor",
						},
					],
				},
			},
		],
	},
	{
		id: "replies",
		name: "AI replies",
		headline: "Answer faster, in your own words.",
		video: "/images/features/violet-ripple.mp4",
		steps: [
			{
				title: "Drafts ready to edit",
				body: "For messages that need an answer, you get a draft to work from instead of a blank page.",
				visual: {
					type: "draft",
					to: "Priya Nair",
					subject: "Re: Revised scope for phase two",
					body: "Hi Priya, thanks for sending this over. The new scope works for us. I will share an updated timeline tomorrow. If anything else changes on your side, send it my way and I will fold it into the plan. Best regards",
					note: "Draft ready for review",
				},
			},
			{
				title: "Pick the tone",
				body: "Switch between professional, casual, formal and friendly until it sounds right for the person you are writing to.",
				visual: {
					type: "draft",
					to: "Priya Nair",
					subject: "Re: Revised scope for phase two",
					body: "Hey Priya, this looks good to me! I’ll get you a fresh timeline tomorrow. Anything else changes, just ping me and I’ll roll it in. Cheers",
					note: "Tone: Casual",
				},
			},
			{
				title: "Or just say it",
				body: "Speak your reply. Mail Monkey strips the filler words, fixes the typos and writes the email for you.",
				visual: {
					type: "chat",
					channel: "Voice note",
					messages: [
						{
							mine: true,
							text: "um, tell Priya the scope is fine and, uh, timeline tomorrow",
						},
						{
							mine: false,
							text: "Hi Priya, the scope looks fine. I will send the timeline tomorrow.",
						},
						{ mine: true, text: "Make it a bit more friendly" },
						{
							mine: false,
							text: "Hi Priya, the scope looks great. You will have the timeline tomorrow!",
						},
					],
				},
			},
		],
	},
	{
		id: "deadlines",
		name: "Deadlines",
		headline: "Dates come out of your mail and onto your radar.",
		video: "/images/features/tidal-glass.mp4",
		steps: [
			{
				title: "Dates are extracted",
				body: "Due dates inside notices and client mail are pulled out for you, without reopening every attachment.",
				visual: {
					type: "agenda",
					heading: "Found in your mail",
					items: [
						{
							when: "Fri",
							what: "Reply to tax notice",
							tag: "Notice",
						},
						{
							when: "Mon",
							what: "Send signed agreement",
							tag: "Client",
						},
						{
							when: "Oct 9",
							what: "Subscription renewal",
							tag: "Billing",
						},
						{
							when: "Oct 14",
							what: "Project review with Priya",
							tag: "Meeting",
						},
					],
				},
			},
			{
				title: "Each becomes a reminder",
				body: "Every extracted date can turn into a reminder, so you do not have to go back to the original email to check it.",
				visual: {
					type: "agenda",
					heading: "Reminders",
					items: [
						{
							when: "Today",
							what: "Tax notice due in 2 days",
							tag: "Soon",
						},
						{
							when: "Sun",
							what: "Agreement due tomorrow",
							tag: "Soon",
						},
						{
							when: "Oct 7",
							what: "Renewal in 2 days",
							tag: "Billing",
						},
						{
							when: "Oct 12",
							what: "Review call in 2 days",
							tag: "Meeting",
						},
					],
				},
			},
			{
				title: "Urgent ones are flagged",
				body: "Time-sensitive mail is marked as urgent when it arrives, ahead of everything else.",
				visual: {
					type: "inbox",
					heading: "Flagged urgent",
					rows: [
						{
							from: "Tax Office",
							subject: "Response required by Friday",
							label: "Urgent",
						},
						{
							from: "Priya Nair",
							subject: "Approval needed today",
							label: "Urgent",
						},
						{
							from: "Hosting",
							subject: "Payment failed on your plan",
							label: "Urgent",
						},
						{
							from: "Orbit Labs",
							subject: "Contract expires tomorrow",
							label: "Urgent",
						},
					],
				},
			},
		],
	},
	{
		id: "assistant",
		name: "Chat assistant",
		headline: "Run your inbox from a chat.",
		video: "/images/features/violet-folds.mp4",
		steps: [
			{
				title: "Alerts where you are",
				body: "Connect Telegram for instant alerts on bills, bookings and important email.",
				visual: {
					type: "chat",
					channel: "Telegram",
					messages: [
						{
							mine: false,
							text: "New important email from Priya Nair: “Can you confirm the date?”",
						},
						{ mine: true, text: "Show me the thread" },
						{
							mine: false,
							text: "Priya is asking whether the 14th still works.",
						},
						{ mine: true, text: "Remind me tonight" },
						{
							mine: false,
							text: "Done. I will remind you this evening.",
						},
					],
				},
			},
			{
				title: "Search and reply by message",
				body: "Ask the assistant to find an email, draft a reply or clean up your inbox.",
				visual: {
					type: "chat",
					channel: "Telegram",
					messages: [
						{ mine: true, text: "Reply that the 14th works" },
						{
							mine: false,
							text: "Draft ready: “Hi Priya, the 14th works for me.” Send it?",
						},
						{ mine: true, text: "Yes, send" },
						{ mine: false, text: "Sent. Anything else?" },
						{ mine: true, text: "Find the Orbit contract" },
					],
				},
			},
			{
				title: "Schedule the meeting",
				body: "Book time from the same chat, with Zoom or Google Meet links connected to your bookings.",
				visual: {
					type: "agenda",
					heading: "Booked",
					items: [
						{
							when: "14th",
							what: "Project review with Priya",
							tag: "Meet",
						},
						{
							when: "15th",
							what: "Intro call with Daniel",
							tag: "Zoom",
						},
						{
							when: "17th",
							what: "Sponsorship terms with Orbit",
							tag: "Meet",
						},
						{ when: "21st", what: "Kickoff with Mia", tag: "Zoom" },
					],
				},
			},
		],
	},
];
