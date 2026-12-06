"use client";

import { WaveformCapsule } from "@marketing/home/components/WaveformCapsule";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@repo/ui/components/dialog";
import {
	formatElapsed,
	useVoiceRecording,
} from "@shared/hooks/use-voice-recording";
import { useEffect, useRef } from "react";

interface VoiceListeningOverlayProps {
	open: boolean;
	onClose: () => void;
	/** Receives the transcribed text once recording stops and transcription succeeds. */
	onTranscript: (text: string) => void;
}

/**
 * Centered "Listening…" overlay for voice input, using
 * the home page's voice ball. Recording starts as soon as the dialog opens
 * and stops when the user taps the ball or closes the dialog.
 */
export function VoiceListeningOverlay({
	open,
	onClose,
	onTranscript,
}: VoiceListeningOverlayProps) {
	const { recordingState, elapsedSeconds, startRecording, stopRecording } =
		useVoiceRecording((text) => {
			if (text.trim()) {
				onTranscript(text);
			}
			onClose();
		});

	// Avoids starting a second recording if this effect re-fires while one
	// is already in flight (e.g. StrictMode double-invoke in dev).
	const startedRef = useRef(false);

	useEffect(() => {
		if (open && !startedRef.current) {
			startedRef.current = true;
			startRecording();
		}
		if (!open) {
			startedRef.current = false;
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const handleOpenChange = (next: boolean) => {
		if (!next) {
			if (recordingState === "recording") {
				stopRecording();
			}
			onClose();
		}
	};

	return (
		<Dialog open={open} onOpenChange={handleOpenChange}>
			<DialogContent className="flex max-w-sm flex-col items-center gap-6 rounded-[32px] border-border/70 bg-card py-10 text-center shadow-2xl">
				<DialogTitle className="font-semibold text-lg">
					{recordingState === "transcribing"
						? "Transcribing…"
						: recordingState === "recording"
							? "Listening…"
							: "Voice input"}
				</DialogTitle>
				<DialogDescription className="-mt-4 text-muted-foreground text-sm">
					Say what you want to ask about your inbox.
				</DialogDescription>

				{/* The same voice ball as on the home page. */}
				<WaveformCapsule
					state={
						recordingState === "recording"
							? "listening"
							: recordingState === "transcribing"
								? "processing"
								: "idle"
					}
					elapsedLabel={formatElapsed(elapsedSeconds)}
					onToggle={
						recordingState === "recording"
							? stopRecording
							: startRecording
					}
				/>
			</DialogContent>
		</Dialog>
	);
}
