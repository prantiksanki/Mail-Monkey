"use client";

import { ArrowRightIcon, ChevronDownIcon, SparklesIcon } from "lucide-react";
import NextLink from "next/link";
import { useEffect, useState } from "react";

const MAILBOX_MODES = [
	{
		name: "Google Workspace",
		score: 94,
		needleAngle: 75,
		status: "Excellent",
		offset: 15,
	},
	{
		name: "Microsoft Outlook",
		score: 91,
		needleAngle: 68,
		status: "Great",
		offset: 28,
	},
	{
		name: "All Inboxes",
		score: 89,
		needleAngle: 62,
		status: "Great",
		offset: 35,
	},
] as const;

const QUERIES = [
	"Which high-priority client emails need replies today?",
	"Summarize the Sequoia Capital partnership thread...",
	"Find all vendor invoice receipts due this week...",
	"Draft a polite follow-up to the investor intro...",
];

export function SemrushBentoCards() {
	// --- Platform & Gauge State ---
	const [modeIdx, setModeIdx] = useState(0);
	const [dropdownOpen, setDropdownOpen] = useState(true);
	const [selectedTab, setSelectedTab] = useState<"all" | "vips" | "deals">(
		"vips",
	);
	const [activeScore, setActiveScore] = useState(94);

	// --- Typewriter State ---
	const [queryIdx, setQueryIdx] = useState(0);
	const [charIdx, setCharIdx] = useState(0);
	const [isDeleting, setIsDeleting] = useState(false);

	// Mode cycle timer
	useEffect(() => {
		const interval = setInterval(() => {
			setModeIdx((prev) => (prev + 1) % MAILBOX_MODES.length);
		}, 5500);
		return () => clearInterval(interval);
	}, []);

	// Smooth counter towards current mode score
	const targetScore = MAILBOX_MODES[modeIdx].score;
	useEffect(() => {
		const timer = setInterval(() => {
			setActiveScore((current) => {
				if (current === targetScore) {
					clearInterval(timer);
					return current;
				}
				const diff = targetScore - current;
				return current + (diff > 0 ? 1 : -1);
			});
		}, 30);
		return () => clearInterval(timer);
	}, [targetScore]);

	// Typewriter effect
	useEffect(() => {
		const fullText = QUERIES[queryIdx];
		const speed = isDeleting ? 25 : 45;

		const timeout = setTimeout(() => {
			if (!isDeleting && charIdx < fullText.length) {
				setCharIdx((prev) => prev + 1);
			} else if (!isDeleting && charIdx === fullText.length) {
				setTimeout(() => setIsDeleting(true), 1800);
			} else if (isDeleting && charIdx > 0) {
				setCharIdx((prev) => prev - 1);
			} else if (isDeleting && charIdx === 0) {
				setIsDeleting(false);
				setQueryIdx((prev) => (prev + 1) % QUERIES.length);
			}
		}, speed);

		return () => clearTimeout(timeout);
	}, [charIdx, isDeleting, queryIdx]);

	const currentMode = MAILBOX_MODES[modeIdx];

	return (
		<div className="mx-auto mt-14 max-w-7xl px-4 sm:px-6">
			<div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
				{/* ========================================================= */}
				{/* CARD 1: BLUE HERO CARD (INBOX TRIAGE & HEALTH GAUGE)      */}
				{/* ========================================================= */}
				<div className="relative flex min-h-[490px] flex-col justify-between overflow-hidden rounded-[32px] border border-white/15 bg-gradient-to-br from-[#0663da] via-[#0557c4] to-[#00388f] p-7 text-white shadow-xl sm:p-10 lg:col-span-7">
					{/* Adobe-Semrush Signature Diagonal Striped Hatch Corner (Seamless Inset) */}
					<div className="diagonal-hatch-white pointer-events-none absolute inset-0 z-0" />

					{/* Card Header Info */}
					<div className="relative z-10 max-w-xl text-left">
						<div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md">
							<span className="size-2 animate-ping rounded-full bg-emerald-400" />
							Live Email Intelligence
						</div>
						<h2 className="text-3xl font-extrabold tracking-tight leading-[1.12] sm:text-4xl">
							Triage, prioritize, and act across all your mail.
						</h2>
						<p className="mt-3 text-sm text-blue-100 leading-relaxed sm:text-base">
							Powered by trusted email intelligence, Pops scores
							urgency, filters noise, highlights high-stakes
							client requests, and prepares instant drafts.
						</p>
					</div>

					{/* Interactive Animated Mock Widget (Inbox Triage & Health) */}
					<div className="relative z-10 mt-8 rounded-2xl border border-slate-100 bg-white p-5 text-slate-900 shadow-2xl sm:p-6">
						{/* Widget Top Bar: Filter chips & Dropdown */}
						<div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
							<div className="flex items-center gap-2">
								<span className="text-base font-bold text-slate-900">
									Inbox Triage &amp; Health
								</span>
								<span className="flex size-6 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white">
									✨
								</span>
							</div>

							{/* Filter tabs: All / VIPs / Deals / More */}
							<div className="flex items-center gap-1.5 text-xs font-semibold">
								<div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
									<button
										type="button"
										onClick={() => setSelectedTab("all")}
										className={`rounded-md px-2.5 py-1 transition-colors ${
											selectedTab === "all"
												? "border border-slate-200/60 bg-white font-bold text-slate-900 shadow-xs"
												: "text-slate-500 hover:text-slate-900"
										}`}
									>
										All Mail
									</button>
									<button
										type="button"
										onClick={() => setSelectedTab("vips")}
										className={`rounded-md px-2.5 py-1 transition-colors ${
											selectedTab === "vips"
												? "border border-slate-200/60 bg-white font-bold text-slate-900 shadow-xs"
												: "text-slate-500 hover:text-slate-900"
										}`}
									>
										VIP Clients
									</button>
									<button
										type="button"
										onClick={() => setSelectedTab("deals")}
										className={`rounded-md px-2.5 py-1 transition-colors ${
											selectedTab === "deals"
												? "border border-slate-200/60 bg-white font-bold text-slate-900 shadow-xs"
												: "text-slate-500 hover:text-slate-900"
										}`}
									>
										Deals
									</button>
									<span className="px-2 py-1 text-slate-400">
										•••
									</span>
								</div>

								{/* Animated Dropdown Trigger */}
								<div className="relative">
									<button
										type="button"
										onClick={() =>
											setDropdownOpen(!dropdownOpen)
										}
										className="flex items-center gap-1.5 rounded-lg border border-sky-400 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition-all hover:bg-sky-100"
									>
										<span>{currentMode.name}</span>
										<ChevronDownIcon
											className={`size-3.5 text-sky-600 transition-transform duration-300 ${
												dropdownOpen ? "rotate-180" : ""
											}`}
										/>
									</button>

									{/* Open Dropdown Menu */}
									{dropdownOpen && (
										<div className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
											<div className="px-3 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
												Connected Providers
											</div>
											<button
												type="button"
												onClick={() => setModeIdx(2)}
												className={`flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-xs font-medium transition-colors ${
													modeIdx === 2
														? "bg-sky-50 font-semibold text-sky-800"
														: "text-slate-700 hover:bg-slate-50"
												}`}
											>
												<span>All Inboxes</span>
												{modeIdx === 2 && (
													<span className="size-1.5 rounded-full bg-sky-600" />
												)}
											</button>
											<button
												type="button"
												onClick={() => setModeIdx(0)}
												className={`flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-xs font-medium transition-colors ${
													modeIdx === 0
														? "bg-sky-50 font-semibold text-sky-800"
														: "text-slate-700 hover:bg-slate-50"
												}`}
											>
												<span>Google Workspace</span>
												{modeIdx === 0 && (
													<span className="size-1.5 rounded-full bg-sky-600" />
												)}
											</button>
											<button
												type="button"
												onClick={() => setModeIdx(1)}
												className={`flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-xs font-medium transition-colors ${
													modeIdx === 1
														? "bg-sky-50 font-semibold text-sky-800"
														: "text-slate-700 hover:bg-slate-50"
												}`}
											>
												<span>Microsoft Outlook</span>
												{modeIdx === 1 && (
													<span className="size-1.5 rounded-full bg-sky-600" />
												)}
											</button>
											<button
												type="button"
												className="flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
											>
												<span>
													Zoho Mail &amp; IMAP
												</span>
											</button>
											<button
												type="button"
												className="flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
											>
												<span>
													Telegram &amp; WhatsApp
												</span>
											</button>
										</div>
									)}
								</div>
							</div>
						</div>

						{/* Gauge and Metrics Section */}
						<div className="mt-5 grid grid-cols-1 items-center gap-5 md:grid-cols-12">
							{/* Semicircle Gauge */}
							<div className="flex flex-col items-center justify-center p-3 md:col-span-5">
								<div className="relative flex h-26 w-44 items-end justify-center overflow-visible">
									<svg
										viewBox="0 0 200 110"
										role="img"
										aria-label="Email triage health gauge"
										className="size-full overflow-visible"
									>
										<defs>
											<linearGradient
												id="semrushGaugeGradient"
												x1="0%"
												y1="0%"
												x2="100%"
												y2="0%"
											>
												<stop
													offset="0%"
													stopColor="#00b4d8"
												/>
												<stop
													offset="50%"
													stopColor="#10b981"
												/>
												<stop
													offset="100%"
													stopColor="#059669"
												/>
											</linearGradient>
										</defs>

										{/* Background Track */}
										<path
											d="M 20 100 A 80 80 0 0 1 180 100"
											fill="none"
											stroke="#e2e8f0"
											strokeWidth="16"
											strokeLinecap="round"
										/>

										{/* Active Colored Arc */}
										<path
											d="M 20 100 A 80 80 0 0 1 180 100"
											fill="none"
											stroke="url(#semrushGaugeGradient)"
											strokeWidth="16"
											strokeDasharray="251.2"
											strokeDashoffset={
												currentMode.offset
											}
											strokeLinecap="round"
											className="transition-all duration-1000 ease-out"
										/>

										{/* Needle / Purple Pointer */}
										<g
											style={{
												transformOrigin: "100px 100px",
												transform: `rotate(${currentMode.needleAngle}deg)`,
												transition:
													"transform 1.2s cubic-bezier(0.34, 1.56, 0.64, 1)",
											}}
										>
											<polygon
												points="100,28 94,40 106,40"
												fill="#a855f7"
											/>
										</g>
									</svg>

									{/* Value display in center */}
									<div className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center leading-none">
										<div className="flex items-baseline gap-1">
											<span className="font-mono text-3xl font-black tracking-tight text-slate-900">
												{activeScore}
											</span>
											<span className="text-xs font-bold text-slate-400">
												/100
											</span>
										</div>
										<span className="mt-1 text-xs font-bold text-emerald-600">
											{currentMode.status}
										</span>
									</div>

									<span className="absolute bottom-0 left-1 text-[11px] font-semibold text-slate-400">
										0
									</span>
									<span className="absolute bottom-0 right-1 text-[11px] font-semibold text-slate-400">
										100
									</span>
								</div>
							</div>

							{/* Stat Counters */}
							<div className="grid grid-cols-2 gap-3 md:col-span-7">
								<div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 transition-all hover:bg-slate-50">
									<div className="text-xs font-medium text-slate-500">
										VIP Response Rate
									</div>
									<div className="mt-1 text-xl font-extrabold text-slate-900">
										99.2%{" "}
										<span className="text-xs font-semibold text-emerald-600">
											Top 1%
										</span>
									</div>
									<div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
										<span className="size-1.5 rounded-full bg-emerald-500" />{" "}
										Zero missed VIPs
									</div>
								</div>

								<div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5 transition-all hover:bg-slate-50">
									<div className="text-xs font-medium text-slate-500">
										Avg Resolution Time
									</div>
									<div className="mt-1 text-xl font-extrabold text-slate-900">
										8 mins
									</div>
									<div className="mt-1 font-semibold text-[11px] text-blue-600">
										⚡ 94% faster replies
									</div>
								</div>

								<div className="col-span-2 flex items-center justify-between rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-xs font-medium text-blue-950">
									<div className="flex items-center gap-2">
										<span className="size-2 animate-pulse rounded-full bg-blue-600" />
										<span>
											Tracking{" "}
											<strong>
												1,420 unread conversations
											</strong>{" "}
											across connected mailboxes
										</span>
									</div>
									<span className="font-bold text-blue-700 hover:underline">
										Details →
									</span>
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* ========================================================= */}
				{/* CARD 2: WHITE LIGHT CARD (ANIMATED STREAMING AI CHAT)     */}
				{/* ========================================================= */}
				<div className="relative flex min-h-[490px] flex-col justify-between overflow-hidden rounded-[32px] border border-slate-200/60 bg-white p-7 text-slate-900 shadow-lg sm:p-10 lg:col-span-5">
					{/* Adobe-Semrush Signature Diagonal Striped Hatch Corner in Blue (Seamless Inset) */}
					<div className="diagonal-hatch-blue pointer-events-none absolute inset-0 z-0" />

					{/* Card Header Info */}
					<div className="relative z-10 text-left">
						<div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-[#0663da]">
							<SparklesIcon className="size-3.5" />
							AI Chief of Staff
						</div>
						<h2 className="text-3xl font-extrabold tracking-tight text-slate-950 leading-[1.12] sm:text-4xl">
							Ask AI. Get instant inbox answers.
						</h2>
						<p className="mt-3 text-sm text-slate-600 leading-relaxed sm:text-base">
							Bring your live email history, client attachments,
							contracts, and bookings directly into conversational
							chat. Ask anything to take immediate action.
						</p>
					</div>

					{/* Interactive Animated AI Search & Chat Box */}
					<div className="relative z-10 mt-8 rounded-2xl border border-slate-200 bg-slate-50/90 p-4 shadow-xs sm:p-5">
						{/* Search / Query Input with animated typing */}
						<div className="mb-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-white p-3 shadow-xs">
							<span className="text-sm font-bold text-blue-600">
								✨
							</span>
							<div className="flex-1 overflow-hidden font-mono text-xs font-medium text-slate-800 sm:text-sm">
								<span>
									{QUERIES[queryIdx].substring(0, charIdx)}
								</span>
								<span className="animate-pulse font-bold text-blue-600">
									|
								</span>
							</div>
							<button
								type="button"
								className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
							>
								<span>Ask</span>
								<ArrowRightIcon className="size-3" />
							</button>
						</div>

						{/* Result Item 1 */}
						<div className="mb-2.5 rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs transition-all hover:border-blue-400">
							<div className="flex items-center justify-between text-xs">
								<div className="flex items-center gap-2">
									<span className="size-2 rounded-full bg-emerald-500" />
									<span className="font-bold text-slate-900">
										Sequoia Capital · Term Sheet
									</span>
								</div>
								<span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
									Urgent: 24h
								</span>
							</div>
							<p className="mt-1 text-xs text-slate-600 leading-relaxed">
								Partner requested updated Q3 MRR sheet and
								founder call schedule.
							</p>
							<div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2">
								<span className="text-[11px] text-slate-400">
									AI Match: 99.4%
								</span>
								<NextLink
									href="/auth/signup"
									className="flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold text-blue-600 transition-colors hover:bg-blue-50 hover:text-blue-800"
								>
									<span>Draft Reply</span>
									<ArrowRightIcon className="size-3" />
								</NextLink>
							</div>
						</div>

						{/* Result Item 2 */}
						<div className="rounded-xl border border-slate-200/90 bg-white p-3 shadow-2xs transition-all hover:border-blue-400">
							<div className="flex items-center justify-between text-xs">
								<div className="flex items-center gap-2">
									<span className="size-2 rounded-full bg-blue-500" />
									<span className="font-bold text-slate-900">
										AWS Enterprise Billing · Invoice
									</span>
								</div>
								<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
									Extracted
								</span>
							</div>
							<p className="mt-1 text-xs text-slate-600 leading-relaxed">
								$4,218.40 due Nov 28. Auto-synced to QuickBooks
								expense tracker.
							</p>
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
