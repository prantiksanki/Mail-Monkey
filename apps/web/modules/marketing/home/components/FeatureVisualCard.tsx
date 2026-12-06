import { cn } from "@repo/ui";
import {
	CalendarDaysIcon,
	CheckIcon,
	MicIcon,
	SendIcon,
	SparklesIcon,
	ZapIcon,
} from "lucide-react";
import Image from "next/image";

import type { FeatureVisual } from "./feature-showcase-data";

const chip =
	"shrink-0 rounded-md bg-[#6a14c4]/10 px-2.5 py-1 font-medium text-[#6a14c4] text-[13px]";

const heading = "mb-3 font-medium text-[19px] text-neutral-900";

/** The product card that sits on top of a feature's video. */
export function FeatureVisualCard({ visual }: { visual: FeatureVisual }) {
	return (
		<div className="rounded-xl bg-white p-6 text-left shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)] sm:p-9">
			{visual.type === "tools" && (
				<>
					<p className={heading}>{visual.heading}</p>
					<ul className="grid grid-cols-3 gap-3">
						{visual.tools.map((tool) => (
							<li
								key={tool.name}
								className="flex flex-col items-center gap-2 rounded-lg border border-neutral-200 px-2 py-4 text-center"
							>
								<Image
									src={tool.icon}
									alt=""
									width={32}
									height={32}
									className="size-8 object-contain"
								/>
								<span className="text-[13.5px] text-neutral-900 leading-tight">
									{tool.name}
								</span>
								<span className="text-[11px] text-neutral-500">
									{tool.status}
								</span>
							</li>
						))}
					</ul>
				</>
			)}

			{visual.type === "inbox" && (
				<>
					<p className={heading}>{visual.heading}</p>
					<ul className="divide-y divide-neutral-100">
						{visual.rows.map((row) => (
							<li
								key={row.subject}
								className="flex items-center gap-4 py-4"
							>
								<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-neutral-100 font-medium text-neutral-700 text-xs">
									{row.from.charAt(0)}
								</span>
								<span className="min-w-0 flex-1">
									<span className="block truncate font-medium text-[15px] text-neutral-900">
										{row.from}
									</span>
									<span className="block truncate text-[13.5px] text-neutral-500">
										{row.subject}
									</span>
								</span>
								<span className={chip}>{row.label}</span>
							</li>
						))}
					</ul>
				</>
			)}

			{visual.type === "rule" && (
				<>
					<p className={heading}>When should this run?</p>
					<div className="rounded-lg border border-neutral-200 p-3 text-[13.5px] text-neutral-600 shadow-sm">
						<p className="flex items-center gap-1.5 font-medium text-neutral-900">
							<ZapIcon className="size-3.5 text-[#6a14c4]" />
							{visual.trigger}
						</p>
						<ul className="mt-2 list-disc space-y-1 pl-5">
							{visual.when.map((condition) => (
								<li key={condition}>{condition}</li>
							))}
						</ul>
					</div>
					<ol className="mt-4 space-y-3">
						{visual.actions.map((action, index) => (
							<li
								key={action}
								className="flex items-center gap-3 text-[15px] text-neutral-800"
							>
								<span className="text-neutral-400">
									{index + 1}
								</span>
								{action}
							</li>
						))}
					</ol>
				</>
			)}

			{visual.type === "draft" && (
				<>
					<div className="space-y-1 border-neutral-100 border-b pb-3 text-[13.5px] text-neutral-500">
						<p>
							To{" "}
							<span className="text-neutral-900">
								{visual.to}
							</span>
						</p>
						<p className="font-medium text-[17px] text-neutral-900">
							{visual.subject}
						</p>
					</div>
					<p className="py-4 text-[15px] text-neutral-700 leading-relaxed">
						{visual.body}
					</p>
					<div className="flex items-center justify-between gap-3">
						<span className="flex items-center gap-1.5 text-[13.5px] text-[#6a14c4]">
							<SparklesIcon className="size-3.5" />
							{visual.note}
						</span>
						<span className="flex items-center gap-1.5 rounded-full bg-neutral-950 px-4 py-1.5 font-medium text-[13.5px] text-white">
							<SendIcon className="size-3" />
							Send
						</span>
					</div>
				</>
			)}

			{visual.type === "agenda" && (
				<>
					<p className={cn(heading, "flex items-center gap-2")}>
						<CalendarDaysIcon className="size-4 text-[#6a14c4]" />
						{visual.heading}
					</p>
					<ul className="space-y-2">
						{visual.items.map((item) => (
							<li
								key={item.what}
								className="flex items-center gap-3 rounded-lg border border-neutral-200 p-3"
							>
								<span className="w-12 shrink-0 font-medium text-[13.5px] text-neutral-500">
									{item.when}
								</span>
								<span className="min-w-0 flex-1 text-[15px] text-neutral-900">
									{item.what}
								</span>
								<span className={chip}>{item.tag}</span>
							</li>
						))}
					</ul>
				</>
			)}

			{visual.type === "chat" && (
				<>
					<p
						className={cn(
							heading,
							"flex items-center gap-2 border-neutral-100 border-b pb-3",
						)}
					>
						{visual.channel === "Voice note" ? (
							<MicIcon className="size-4 text-[#6a14c4]" />
						) : (
							<CheckIcon className="size-4 text-emerald-600" />
						)}
						{visual.channel}
					</p>
					<ul className="flex flex-col gap-2.5">
						{visual.messages.map((message) => (
							<li
								key={message.text}
								className={cn(
									"max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug",
									message.mine
										? "self-end bg-neutral-950 text-white"
										: "self-start bg-neutral-100 text-neutral-800",
								)}
							>
								{message.text}
							</li>
						))}
					</ul>
				</>
			)}
		</div>
	);
}
