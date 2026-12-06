"use client";

import { OrbBloop } from "@repo/ui/components/orb-bloop";
import { BLOOP_PALETTES } from "@repo/ui/components/orb-bloop-utils/palettes";
import { BloopState } from "@repo/ui/components/orb-bloop-utils/types";
import { Loader2Icon, MicIcon, SquareIcon } from "lucide-react";

export type WaveformState = "idle" | "listening" | "processing";

interface WaveformCapsuleProps {
	state: WaveformState;
	elapsedLabel: string;
	disabled?: boolean;
	onToggle: () => void;
}

const ORB_SIZE = 220;
const COLORS = BLOOP_PALETTES.purple;

const ORB_STATES: Record<WaveformState, BloopState> = {
	idle: BloopState.idle,
	listening: BloopState.listen,
	processing: BloopState.think,
};

export function WaveformCapsule({
	state,
	elapsedLabel,
	disabled,
	onToggle,
}: WaveformCapsuleProps) {
	const isListening = state === "listening";
	const isProcessing = state === "processing";

	return (
		<div className="flex flex-col items-center gap-3">
			<button
				type="button"
				onClick={onToggle}
				disabled={disabled || isProcessing}
				aria-label={isListening ? "Stop recording" : "Start talking"}
				className="group relative flex items-center justify-center rounded-full outline-none transition-transform hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-[#6a14c4] focus-visible:ring-offset-4 disabled:cursor-not-allowed"
				style={{ width: ORB_SIZE, height: ORB_SIZE }}
			>
				{/* Still version, seen where the browser has no WebGPU */}
				<span
					aria-hidden="true"
					className="absolute inset-[3%] rounded-full bg-[linear-gradient(180deg,#fcf7ff_8%,#b07df2_45%,#6a14c4_75%)] shadow-[0_24px_50px_-18px_rgba(106,20,196,0.55)]"
				/>
				<OrbBloop
					size={ORB_SIZE}
					className="relative"
					state={ORB_STATES[state]}
					audioMode={isListening ? "mic" : "ambient"}
					bloopColorMain={COLORS.main}
					bloopColorLow={COLORS.low}
					bloopColorMid={COLORS.mid}
					bloopColorHigh={COLORS.high}
				/>
			</button>

			<span className="flex items-center gap-2 font-medium text-[13px] text-muted-foreground tabular-nums">
				{isProcessing ? (
					<Loader2Icon className="size-4 animate-spin" />
				) : isListening ? (
					<SquareIcon className="size-3.5 fill-destructive text-destructive" />
				) : (
					<MicIcon className="size-4" />
				)}
				{isListening
					? `${elapsedLabel} · tap to stop`
					: isProcessing
						? "Transcribing"
						: "Tap the orb to talk"}
			</span>
		</div>
	);
}
