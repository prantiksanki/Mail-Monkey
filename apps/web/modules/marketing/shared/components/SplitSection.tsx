import { cn } from "@repo/ui";
import Image from "next/image";
import NextLink from "next/link";
import type { ReactNode } from "react";

import { Eyebrow } from "./Showcase";
import { VideoStage } from "./VideoStage";

/** Large copy on one side, a wide product panel over video on the other. */
export function SplitSection({
	eyebrow,
	title,
	body,
	video,
	flip,
	action,
	children,
}: {
	eyebrow: string;
	title: string;
	body?: string;
	video: string;
	flip?: boolean;
	action?: { href: string; label: string };
	children: ReactNode;
}) {
	return (
		<div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-12">
			<div className={cn("lg:col-span-4", flip && "lg:order-2")}>
				<Eyebrow>{eyebrow}</Eyebrow>
				<h3 className="mt-3 font-medium text-[30px] text-foreground leading-[1.12] tracking-[-0.02em] sm:text-[40px]">
					{title}
				</h3>
				{body && (
					<p className="mt-5 text-[17px] text-muted-foreground leading-relaxed">
						{body}
					</p>
				)}
				{action && (
					<NextLink
						href={action.href}
						prefetch
						className="mt-7 inline-block rounded-full border-2 border-[#8b5cf6] bg-neutral-950 px-5 py-2.5 font-medium text-[14px] text-white transition-colors hover:bg-neutral-800"
					>
						{action.label}
					</NextLink>
				)}
			</div>
			<VideoStage
				video={video}
				className="min-h-[460px] rounded-none sm:p-12 lg:col-span-8 lg:min-h-[580px]"
			>
				{children}
			</VideoStage>
		</div>
	);
}

const CONNECTORS = [
	{
		group: "Mail",
		tools: [
			["Gmail", "gmail-logo.png"],
			["Outlook", "outlook-logo.png"],
			["Zoho", "zoho-logo.svg"],
		],
	},
	{
		group: "Messages",
		tools: [
			["Telegram", "telegram-logo.svg"],
			["WhatsApp", "whatsapp-logo.svg"],
		],
	},
	{
		group: "Meetings",
		tools: [
			["Google Meet", "googlemeet-logo.svg"],
			["Zoom", "zoom-mark.svg"],
		],
	},
	{
		group: "Calendar",
		tools: [["Google Calendar", "google-calendar-logo.svg"]],
	},
];

/** A mail table with the tools that feed it listed underneath. */
export function InboxTable({
	heading,
	rows,
}: {
	heading: string;
	rows: { from: string; subject: string; label: string }[];
}) {
	return (
		<div className="mx-auto w-full max-w-2xl space-y-3 text-left">
			<div className="overflow-hidden rounded-xl bg-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)]">
				<p className="border-neutral-100 border-b px-5 py-3.5 font-medium text-[15px] text-neutral-900">
					{heading}
				</p>
				<table className="w-full table-fixed text-[13px]">
					<thead className="bg-neutral-50 text-neutral-500">
						<tr>
							<th className="px-5 py-2 text-left font-normal">
								From
							</th>
							<th className="hidden w-[46%] py-2 text-left font-normal md:table-cell">
								Subject
							</th>
							<th className="w-[110px] px-5 py-2 text-right font-normal">
								Label
							</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-neutral-100">
						{rows.map((row) => (
							<tr key={row.subject}>
								<td className="truncate px-5 py-3.5 text-neutral-900">
									{row.from}
								</td>
								<td className="hidden truncate py-3.5 text-neutral-600 md:table-cell">
									{row.subject}
								</td>
								<td className="px-5 py-3.5 text-right">
									<span className="whitespace-nowrap rounded-full bg-[#6a14c4]/10 px-2.5 py-1 text-[#6a14c4] text-[12px]">
										{row.label}
									</span>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>

			<div className="rounded-xl bg-white p-5 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)]">
				<p className="font-medium text-[15px] text-neutral-900">
					Connectors
				</p>
				<div className="mt-3 grid grid-cols-2 gap-4 border-neutral-100 border-t pt-3 sm:grid-cols-4">
					{CONNECTORS.map((column) => (
						<div key={column.group}>
							<p className="text-[10px] text-neutral-400 uppercase tracking-[0.16em]">
								{column.group}
							</p>
							<ul className="mt-2 space-y-2">
								{column.tools.map(([name, icon]) => (
									<li
										key={name}
										className="flex items-center gap-2 text-[12.5px] text-neutral-800"
									>
										<Image
											src={`/images/${icon}`}
											alt=""
											width={16}
											height={16}
											className="size-4 shrink-0 object-contain"
										/>
										{name}
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
