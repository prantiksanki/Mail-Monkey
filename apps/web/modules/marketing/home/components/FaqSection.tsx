import { Google_Sans } from "next/font/google";

const sans = Google_Sans({
	weight: ["400", "500", "700"],
	subsets: ["latin"],
	fallback: ["system-ui", "sans-serif"],
	adjustFontFallback: false,
});

interface FaqItem {
	question: string;
	answer: string;
}

const faqItems: FaqItem[] = [
	{
		question: "Do you read my emails?",
		answer: "Rules run on your own mailbox via the Gmail API. We only look at subject lines, senders, and bodies when a condition requires it, and only for the length of the call. Nothing is stored on our servers.",
	},
	{
		question: 'What counts as an "email processed"?',
		answer: "Any incoming email that matches an active rule and triggers an action. Emails that don't match a rule don't count against your monthly quota.",
	},
	{
		question: "Which email providers does Mail Monkey support?",
		answer: "Gmail, Outlook, Zoho Mail, and any custom email address over IMAP/SMTP - connect your own domain too. You can connect multiple accounts across all of them and manage them from one dashboard.",
	},
	{
		question: "How does the rule engine work?",
		answer: "You define rules using conditions (sender, subject, body keywords, date) and actions (label, archive, forward, reply, delete). Rules run automatically the moment a matching email arrives. You can also describe a rule in plain English and let the AI assistant set it up.",
	},
	{
		question: "Can I cancel or change my plan at any time?",
		answer: "Yes. You can upgrade, downgrade, or cancel at any time from billing settings. Your rules keep running until the end of the billing period.",
	},
];

export function FaqSection() {
	return (
		<section
			id="faq"
			className={`${sans.className} w-full scroll-mt-24 border-neutral-200/70 border-t bg-white px-4 py-20 text-left text-neutral-950 sm:px-6 sm:py-24`}
		>
			<div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16">
				<h2 className="font-[family-name:inherit] font-normal text-3xl leading-[1.12] tracking-[-0.02em] sm:text-[2.75rem]">
					Frequently asked questions
				</h2>

				<div className="border-neutral-300 border-t">
					{faqItems.map((item, index) => (
						<details
							key={item.question}
							className="group border-neutral-300 border-b"
							open={index === 0}
						>
							<summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-7 text-lg text-neutral-500 transition-colors hover:text-neutral-950 group-open:text-neutral-950 [&::-webkit-details-marker]:hidden">
								{item.question}
								<span
									aria-hidden="true"
									className="shrink-0 text-2xl leading-none"
								>
									<span className="group-open:hidden">+</span>
									<span className="hidden group-open:inline">
										−
									</span>
								</span>
							</summary>
							<p className="max-w-3xl pb-7 text-[17px] text-neutral-500 leading-relaxed">
								{item.answer}
							</p>
						</details>
					))}
				</div>
			</div>
		</section>
	);
}
