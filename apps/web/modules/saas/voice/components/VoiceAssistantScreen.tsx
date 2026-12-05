"use client";

import { useChat } from "@ai-sdk/react";
import { eventIteratorToStream } from "@orpc/client";
import { cn } from "@repo/ui";
import { ActionConfirmationCard } from "@saas/ai-assistant/components/ActionConfirmationCard";
import { GATED_TOOL_NAMES } from "@saas/ai-assistant/components/ChatView";
import type { DraftEdit } from "@saas/ai-assistant/components/EmailDraftEditor";
import { useCreateConversationMutation } from "@saas/ai-assistant/lib/ai-assistant-api";
import { useActiveMailboxId } from "@saas/conversations/lib/conversations-api";
import { useVoiceRecording } from "@shared/hooks/use-voice-recording";
import { orpcClient } from "@shared/lib/orpc-client";
import {
	lastAssistantMessageIsCompleteWithApprovalResponses,
	type UIMessage,
} from "ai";
import {
	Loader2Icon,
	MicIcon,
	SquareIcon,
	Volume2Icon,
	VolumeXIcon,
	XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useLiveTranscript } from "../lib/use-live-transcript";

type Phase = "idle" | "listening" | "transcribing" | "thinking" | "speaking";

/**
 * Full-screen voice assistant. Speech → text uses the existing Sarvam
 * transcription; the command then goes to the existing inbox assistant,
 * which works out the intent and runs actions through backend tools.
 * Sensitive actions (send, reply, delete, bulk archive…) stop at a
 * confirmation card — nothing runs on voice alone.
 */
export function VoiceAssistantScreen() {
	const router = useRouter();
	const mailboxId = useActiveMailboxId();
	const createConversation = useCreateConversationMutation(mailboxId);
	const [conversationId, setConversationId] = useState<string | null>(null);
	const [pendingText, setPendingText] = useState<string | null>(null);
	const [heard, setHeard] = useState("");
	const [muted, setMuted] = useState(false);

	const onTranscript = useCallback(
		(text: string) => {
			const clean = text.trim();
			if (!clean) {
				toast.info("I didn't catch that — try again.");
				return;
			}
			setHeard(clean);
			if (conversationId) {
				setPendingText(clean);
				return;
			}
			// The first command starts a conversation so follow-ups have context.
			createConversation.mutate(clean.slice(0, 60), {
				onSuccess: (res) => {
					setConversationId(res.conversation.id);
					setPendingText(clean);
				},
				onError: () =>
					toast.error("Couldn't start the assistant. Try again."),
			});
		},
		[conversationId, createConversation],
	);
	// Live captions while speaking (browser recognizer); also the fallback
	// command if server transcription fails.
	const live = useLiveTranscript();
	const liveTextRef = useRef("");
	liveTextRef.current = live.text;
	const onTranscribeError = useCallback(
		(message: string) => {
			const fallback = liveTextRef.current.trim();
			if (fallback) {
				onTranscript(fallback);
			} else {
				toast.error(message);
			}
		},
		[onTranscript],
	);
	const recording = useVoiceRecording(
		onTranscript,
		"authenticated",
		onTranscribeError,
	);
	const { recordingState, elapsedSeconds } = recording;
	const startRecording = () => {
		live.start();
		recording.startRecording();
	};
	const stopRecording = () => {
		live.stop();
		recording.stopRecording();
	};
	// While speaking, show what is being understood word by word.
	const shownHeard =
		recordingState === "idle"
			? heard
			: live.text || (recordingState === "recording" ? "…" : heard);

	return (
		<div className="relative flex h-full flex-col items-center bg-background px-6 py-6">
			<div className="flex w-full max-w-2xl items-center justify-between">
				<button
					type="button"
					onClick={() => setMuted((m) => !m)}
					className="rounded-full p-2 text-muted-foreground hover:bg-muted"
					aria-label={
						muted
							? "Turn spoken replies on"
							: "Turn spoken replies off"
					}
				>
					{muted ? (
						<VolumeXIcon className="size-5" />
					) : (
						<Volume2Icon className="size-5" />
					)}
				</button>
				<p className="font-medium text-muted-foreground text-sm">
					Voice assistant
				</p>
				<button
					type="button"
					onClick={() => {
						window.speechSynthesis?.cancel();
						router.push("/app/chats");
					}}
					className="rounded-full p-2 text-muted-foreground hover:bg-muted"
					aria-label="Exit voice assistant"
				>
					<XIcon className="size-5" />
				</button>
			</div>

			{conversationId && mailboxId ? (
				<VoiceSession
					key={conversationId}
					mailboxId={mailboxId}
					conversationId={conversationId}
					pendingText={pendingText}
					onConsumed={() => setPendingText(null)}
					recordingState={recordingState}
					elapsedSeconds={elapsedSeconds}
					startRecording={startRecording}
					stopRecording={stopRecording}
					heard={shownHeard}
					muted={muted}
				/>
			) : (
				<VoiceStage
					phase={
						recordingState === "recording"
							? "listening"
							: recordingState === "transcribing" ||
									createConversation.isPending
								? "transcribing"
								: "idle"
					}
					elapsedSeconds={elapsedSeconds}
					onMic={() =>
						recordingState === "recording"
							? stopRecording()
							: startRecording()
					}
					onStop={stopRecording}
					heard={shownHeard}
					reply=""
					disabled={!mailboxId}
				/>
			)}
		</div>
	);
}

function VoiceSession({
	mailboxId,
	conversationId,
	pendingText,
	onConsumed,
	recordingState,
	elapsedSeconds,
	startRecording,
	stopRecording,
	heard,
	muted,
}: {
	mailboxId: string;
	conversationId: string;
	pendingText: string | null;
	onConsumed: () => void;
	recordingState: string;
	elapsedSeconds: number;
	startRecording: () => void;
	stopRecording: () => void;
	heard: string;
	muted: boolean;
}) {
	const [speaking, setSpeaking] = useState(false);
	const spokenIds = useRef(new Set<string>());
	// The user's edits to drafted emails, by tool-call id (sent with approval).
	const toolEditsRef = useRef<Record<string, DraftEdit>>({});
	const { messages, status, sendMessage, addToolApprovalResponse, stop } =
		useChat({
			id: conversationId,
			sendAutomaticallyWhen:
				lastAssistantMessageIsCompleteWithApprovalResponses,
			onError: (error) =>
				toast.error(error.message ?? "Something went wrong"),
			transport: {
				async sendMessages(options) {
					return eventIteratorToStream(
						await orpcClient.ai.inboxAssistant(
							{
								mailboxId,
								conversationId,
								messages: options.messages,
								timeZone:
									Intl.DateTimeFormat().resolvedOptions()
										.timeZone,
								toolEdits: toolEditsRef.current,
							},
							{ signal: options.abortSignal },
						),
					);
				},
				reconnectToStream() {
					throw new Error("Unsupported");
				},
			},
		});

	useEffect(() => {
		if (pendingText && status !== "streaming" && status !== "submitted") {
			window.speechSynthesis?.cancel();
			sendMessage({ text: pendingText });
			onConsumed();
		}
	}, [pendingText, status, sendMessage, onConsumed]);

	const last = [...messages].reverse().find((m) => m.role === "assistant") as
		| UIMessage
		| undefined;
	const replyText = last ? plainText(last) : "";
	const busy = status === "streaming" || status === "submitted";

	// What is playing now; bumping `speechRun` cancels a reply still loading.
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const speechRun = useRef(0);
	const stopSpeaking = useCallback(() => {
		speechRun.current += 1;
		audioRef.current?.pause();
		audioRef.current = null;
		window.speechSynthesis?.cancel();
		setSpeaking(false);
	}, []);
	useEffect(() => stopSpeaking, [stopSpeaking]);
	useEffect(() => {
		if (muted) {
			stopSpeaking();
		}
	}, [muted, stopSpeaking]);

	// Read the finished answer aloud in a natural Indian voice (Sarvam);
	// the browser's own speech synthesis is the fallback.
	useEffect(() => {
		if (
			muted ||
			busy ||
			!last ||
			!replyText ||
			spokenIds.current.has(last.id)
		) {
			return;
		}
		spokenIds.current.add(last.id);
		const text = replyText.slice(0, 600);
		const run = ++speechRun.current;
		setSpeaking(true);
		const browserVoice = () => {
			const synth = window.speechSynthesis;
			if (!synth || speechRun.current !== run) {
				setSpeaking(false);
				return;
			}
			const utterance = new SpeechSynthesisUtterance(text);
			utterance.onend = () => setSpeaking(false);
			utterance.onerror = () => setSpeaking(false);
			synth.speak(utterance);
		};
		orpcClient.ai
			.speak({ text })
			.then(({ audio, mediaType }) => {
				if (speechRun.current !== run) {
					return;
				}
				const player = new Audio(`data:${mediaType};base64,${audio}`);
				audioRef.current = player;
				player.onended = () => {
					if (speechRun.current === run) {
						setSpeaking(false);
					}
				};
				return player.play();
			})
			.catch(browserVoice);
	}, [busy, last, replyText, muted]);

	const pendingApprovals = (last?.parts ?? []).filter(
		(p) =>
			p.type.startsWith("tool-") &&
			GATED_TOOL_NAMES.has(p.type.slice("tool-".length)) &&
			(p as { state?: string }).state === "approval-requested",
	) as unknown as Array<{
		type: string;
		state: string;
		toolCallId?: string;
		input?: Record<string, unknown>;
		approval?: { id: string };
	}>;

	const phase: Phase =
		recordingState === "recording"
			? "listening"
			: recordingState === "transcribing"
				? "transcribing"
				: busy
					? "thinking"
					: speaking
						? "speaking"
						: "idle";

	return (
		<VoiceStage
			phase={phase}
			elapsedSeconds={elapsedSeconds}
			onMic={() => {
				stopSpeaking();
				if (recordingState === "recording") {
					stopRecording();
				} else {
					startRecording();
				}
			}}
			onStop={() => {
				if (recordingState === "recording") {
					stopRecording();
				}
				if (busy) {
					stop();
				}
				stopSpeaking();
			}}
			heard={heard}
			reply={replyText}
		>
			{pendingApprovals.map((part) => (
				<ActionConfirmationCard
					key={part.approval?.id ?? part.type}
					toolName={part.type.slice("tool-".length)}
					state={part.state}
					input={part.input ?? {}}
					onRespond={(approved, edit) => {
						if (!part.approval?.id) {
							return;
						}
						if (
							approved &&
							edit &&
							part.toolCallId &&
							Object.keys(edit).length > 0
						) {
							toolEditsRef.current[part.toolCallId] = edit;
						}
						addToolApprovalResponse({
							id: part.approval.id,
							approved,
							reason: approved ? undefined : "User declined",
						});
					}}
				/>
			))}
		</VoiceStage>
	);
}

const PHASE_LABEL: Record<Phase, string> = {
	idle: "Tap the microphone and speak",
	listening: "Listening…",
	transcribing: "Recognizing speech…",
	thinking: "Working on it…",
	speaking: "Speaking…",
};

function VoiceStage({
	phase,
	elapsedSeconds,
	onMic,
	onStop,
	heard,
	reply,
	disabled,
	children,
}: {
	phase: Phase;
	elapsedSeconds: number;
	onMic: () => void;
	onStop: () => void;
	heard: string;
	reply: string;
	disabled?: boolean;
	children?: React.ReactNode;
}) {
	const active = phase !== "idle";
	return (
		<div className="flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-8">
			<div className="relative flex items-center justify-center">
				{phase === "listening" && (
					<>
						<span className="absolute size-56 animate-ping rounded-full bg-primary/10" />
						<span className="absolute size-44 animate-pulse rounded-full bg-primary/20" />
					</>
				)}
				{(phase === "thinking" || phase === "transcribing") && (
					<span className="absolute size-44 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
				)}
				{phase === "speaking" && (
					<span className="absolute size-44 animate-pulse rounded-full bg-primary/15" />
				)}
				<button
					type="button"
					onClick={onMic}
					disabled={disabled || phase === "transcribing"}
					aria-label={
						phase === "listening"
							? "Stop listening"
							: "Start speaking"
					}
					className={cn(
						"relative flex size-36 items-center justify-center rounded-full text-primary-foreground shadow-xl transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40 disabled:opacity-60",
						phase === "listening"
							? "scale-105 bg-red-500"
							: "bg-primary hover:scale-105",
					)}
				>
					{phase === "transcribing" ? (
						<Loader2Icon className="size-12 animate-spin" />
					) : phase === "listening" ? (
						<SquareIcon className="size-10 fill-current" />
					) : (
						<MicIcon className="size-14" />
					)}
				</button>
			</div>

			<div className="space-y-1 text-center" aria-live="polite">
				<p className="font-medium text-lg">{PHASE_LABEL[phase]}</p>
				{phase === "listening" && (
					<p className="text-muted-foreground text-sm tabular-nums">
						0:{String(elapsedSeconds).padStart(2, "0")}
					</p>
				)}
			</div>

			{heard && (
				<p
					aria-live="polite"
					className={cn(
						"max-w-xl text-center",
						phase === "listening"
							? "text-foreground text-lg"
							: "text-muted-foreground",
					)}
				>
					{phase === "listening" ? heard : `“${heard}”`}
				</p>
			)}
			{reply && (
				<div className="max-h-[30vh] w-full overflow-y-auto rounded-2xl bg-muted/50 px-5 py-4 text-center text-base leading-relaxed">
					{reply}
				</div>
			)}
			{children && <div className="w-full space-y-3">{children}</div>}

			{active && (
				<button
					type="button"
					onClick={onStop}
					className="rounded-full border px-5 py-2 font-medium text-sm hover:bg-muted"
				>
					Stop
				</button>
			)}
		</div>
	);
}

/** Assistant text without markdown symbols, for display and speech. */
function plainText(message: UIMessage): string {
	return message.parts
		.filter((p): p is { type: "text"; text: string } => p.type === "text")
		.map((p) => p.text)
		.join("\n")
		.replace(/```[\s\S]*?```/g, "")
		.replace(/[*_`#>]+/g, "")
		.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}
