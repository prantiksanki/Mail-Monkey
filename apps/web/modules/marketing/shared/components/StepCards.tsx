import { CheckIcon } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import { STAGE_VIDEOS } from "../lib/stage-videos";
import { SectionHeader } from "./Showcase";
import { VideoStage } from "./VideoStage";

const card =
	"w-full max-w-[250px] rounded-xl bg-white p-4 text-left shadow-[0_24px_44px_-20px_rgba(0,0,0,0.55)]";

const tile =
	"flex size-14 items-center justify-center rounded-2xl border border-neutral-200 bg-white";

/** The integration linked to Mail Monkey. */
export function ConnectMock({ logo, name }: { logo: string; name: string }) {
	return (
		<div className={card}>
			<div className="flex items-center justify-center gap-3">
				<span className={tile}>
					<Image
						src={logo}
						alt=""
						width={30}
						height={30}
						className="size-[30px] object-contain"
					/>
				</span>
				<span className="w-8 border-neutral-300 border-t-2 border-dashed" />
				<span className={tile}>
					<Image
						src="/images/mailmonkey-icon.png"
						alt=""
						width={30}
						height={30}
						className="size-[30px] object-contain"
					/>
				</span>
			</div>
			<p className="mt-3 rounded-lg bg-neutral-950 py-2 text-center font-medium text-[12px] text-white">
				Connect {name}
			</p>
		</div>
	);
}

/** A few switches, the first two turned on. */
export function ChoiceMock({
	title,
	options,
}: {
	title: string;
	options: string[];
}) {
	return (
		<div className={card}>
			<p className="font-medium text-[13px] text-neutral-900">{title}</p>
			<ul className="mt-2 divide-y divide-neutral-100">
				{options.map((option, index) => (
					<li
						key={option}
						className="flex items-center justify-between gap-3 py-2 text-[12.5px] text-neutral-700"
					>
						{option}
						<span
							className={`flex h-4 w-7 shrink-0 rounded-full p-0.5 ${index < 2 ? "justify-end bg-[#6a14c4]" : "bg-neutral-200"}`}
						>
							<span className="size-3 rounded-full bg-white" />
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

/** A finished-it notification. */
export function DoneMock({ title, detail }: { title: string; detail: string }) {
	return (
		<div className={card}>
			<div className="flex items-start gap-3">
				<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
					<CheckIcon className="size-4" />
				</span>
				<div>
					<p className="font-medium text-[13px] text-neutral-900 leading-snug">
						{title}
					</p>
					<p className="mt-1 text-[12px] text-neutral-500 leading-snug">
						{detail}
					</p>
				</div>
			</div>
		</div>
	);
}

const VIDEOS = [STAGE_VIDEOS.ripple, STAGE_VIDEOS.tidal, STAGE_VIDEOS.flutes];

/** "How it works": a numbered timeline with a video mockup for every step. */
export function StepCards({
	title,
	steps,
	mocks,
}: {
	title: string;
	steps: { title: string; description: string }[];
	mocks: ReactNode[];
}) {
	return (
		<section
			id="how-it-works"
			className="w-full scroll-mt-24 bg-[#faf8fd] px-6 py-20 sm:px-8 sm:py-24"
		>
			<div className="mx-auto flex max-w-7xl flex-col gap-14">
				<SectionHeader eyebrow="How it works" title={title} />
				<ol className="grid gap-x-6 gap-y-12 lg:grid-cols-3">
					{steps.map((step, index) => (
						<li key={step.title} className="group flex flex-col">
							<div className="relative mb-6 flex items-center">
								<span className="z-10 flex size-11 shrink-0 items-center justify-center rounded-full bg-neutral-950 font-medium text-[15px] text-white">
									{index + 1}
								</span>
								{index < steps.length - 1 && (
									<span className="-right-6 absolute left-11 h-px bg-gradient-to-r from-neutral-950/50 to-neutral-950/10 max-lg:hidden" />
								)}
							</div>
							<div className="group-hover:-translate-y-1.5 flex-1 overflow-hidden rounded-3xl bg-white p-3 shadow-[0_30px_60px_-40px_rgba(60,10,120,0.5)] transition-transform duration-300">
								<VideoStage
									video={
										VIDEOS[index % VIDEOS.length] ??
										STAGE_VIDEOS.ripple
									}
									className="h-60 items-center rounded-2xl sm:p-6"
								>
									{mocks[index]}
								</VideoStage>
								<div className="px-4 pt-6 pb-4">
									<h3 className="font-medium text-[22px] text-foreground leading-snug">
										{step.title}
									</h3>
									<p className="mt-2 text-[16px] text-muted-foreground leading-relaxed">
										{step.description}
									</p>
								</div>
							</div>
						</li>
					))}
				</ol>
			</div>
		</section>
	);
}
