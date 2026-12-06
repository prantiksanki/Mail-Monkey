"use client";

import { cn } from "@repo/ui";
import {
	AiMark,
	AiModeButton,
	AiRimStyles,
} from "@repo/ui/components/ai-mode-button";
import { Button } from "@repo/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@repo/ui/components/dialog";
import { useSession } from "@saas/auth/hooks/use-session";
import { Loader2Icon, RefreshCwIcon, VideoIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
	useCreateMeetingMutation,
	useGenerateDraftsMutation,
	useInboxMessageQuery,
} from "../lib/inbox-api";

type Tone = "professional" | "friendly" | "formal";

const TONES: Tone[] = ["professional", "friendly", "formal"];

const TONE_LABEL: Record<Tone, string> = {
	professional: "Professional",
	friendly: "Friendly",
	formal: "Formal",
};

interface Draft {
	tone: Tone;
	confidence: "high" | "medium" | "low";
	body: string;
}

const CONFIDENCE_LABEL: Record<Draft["confidence"], string> = {
	high: "High confidence",
	medium: "Medium confidence",
	low: "Low confidence",
};

type MeetingProvider = "google" | "zoom" | "zoho" | "outlook";

const MEETING_PROVIDERS: MeetingProvider[] = [
	"google",
	"zoom",
	"zoho",
	"outlook",
];

const MEETING_PROVIDER_LABEL: Record<MeetingProvider, string> = {
	google: "Google Meet",
	zoom: "Zoom",
	zoho: "Zoho Meeting",
	outlook: "Teams",
};

/** Short labels for the provider toggle, where space is tight. */
const MEETING_PROVIDER_SHORT: Record<MeetingProvider, string> = {
	google: "Meet",
	zoom: "Zoom",
	zoho: "Zoho",
	outlook: "Teams",
};

const MEETING_RECONNECT_HINT: Record<MeetingProvider, string> = {
	google: "Reconnect Google (with calendar access) to create Meet links.",
	zoom: "Connect Zoom in Settings → Integrations to create Zoom links.",
	zoho: "Connect Zoho in Settings → Integrations to create Zoho Meeting links.",
	outlook: "Connect an Outlook mailbox to create Teams links.",
};

/** Steps shown in the loading animation, echoing the analysis pipeline. */
const LOADING_STEPS = [
	"Reading email subject & body",
	"Loading thread context",
	"Detecting intent",
	"Generating 3 draft variants",
];

/** Best-effort HTML → plain text for feeding the model a clean body. */
function htmlToText(html: string): string {
	return html
		.replace(/<style[\s\S]*?<\/style>/gi, " ")
		.replace(/<script[\s\S]*?<\/script>/gi, " ")
		.replace(/<\/(p|div|br|li|tr|h[1-6])>/gi, "\n")
		.replace(/<[^>]+>/g, " ")
		.replace(/&nbsp;/gi, " ")
		.replace(/&amp;/gi, "&")
		.replace(/&lt;/gi, "<")
		.replace(/&gt;/gi, ">")
		.replace(/[ \t]+/g, " ")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Returns the first candidate that is (or contains) a valid email address.
 * Handles both bare `a@b.com` and RFC822 `Name <a@b.com>` forms, and falls
 * back to "" so we never put a display name in the To header (which Gmail
 * rejects as an "Invalid To header").
 */
function pickEmail(...candidates: Array<string | undefined | null>): string {
	for (const raw of candidates) {
		const value = raw?.trim();
		if (!value) {
			continue;
		}
		const angle = value.match(/<([^>]+)>/);
		if (angle && EMAIL_RE.test(angle[1].trim())) {
			return angle[1].trim();
		}
		if (EMAIL_RE.test(value)) {
			return value;
		}
	}
	return "";
}

function wordCount(text: string): number {
	const trimmed = text.trim();
	return trimmed ? trimmed.split(/\s+/).length : 0;
}

/** Formats a Date for a `datetime-local` input value (local time, no seconds). */
function toDatetimeLocalValue(d: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MEETING_DURATIONS = [15, 30, 45, 60] as const;

export interface UseDraftPayload {
	to: string;
	subject: string;
	body: string;
}

interface AiDraftPanelProps {
	mailboxId: string;
	messageId: string;
	/** Loads the chosen draft into the reply composer. */
	onUseDraft: (payload: UseDraftPayload) => void;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}

export function AiDraftPanel({
	mailboxId,
	messageId,
	onUseDraft,
	open,
	onOpenChange,
}: AiDraftPanelProps) {
	const { user } = useSession();
	// Reuses the same cache entry MessageDetail populated — no extra request.
	const { data: message } = useInboxMessageQuery(mailboxId, messageId);
	const generate = useGenerateDraftsMutation(mailboxId);
	const createMeeting = useCreateMeetingMutation(mailboxId);

	const [drafts, setDrafts] = useState<Draft[] | null>(null);
	const [intent, setIntent] = useState<string | null>(null);
	const [activeTone, setActiveTone] = useState<Tone>("professional");
	const [meetLink, setMeetLink] = useState<string | null>(null);
	const [problem, setProblem] = useState<string | null>(null);
	// Whether drafts were already asked for since the window opened.
	const requested = useRef(false);

	// Reset when the user switches to a different email.
	useEffect(() => {
		setIntent(null);
		setDrafts(null);
		setActiveTone("professional");
		setMeetLink(null);
		setProblem(null);
		requested.current = false;
		generate.reset();
		createMeeting.reset();
	}, [messageId]);

	const runGenerate = () => {
		if (!message) {
			return;
		}
		const body = message.bodyText?.trim()
			? message.bodyText
			: htmlToText(message.bodyHtml ?? "");
		if (!body) {
			setProblem("This email has no readable text to reply to.");
			return;
		}
		setProblem(null);
		generate.mutate(
			{
				subject: message.subject || undefined,
				body,
				fromName: message.from || undefined,
				fromEmail: message.fromEmail || undefined,
				senderName: user?.name || undefined,
			},
			{
				onSuccess: (result) => {
					setIntent(result.intent);
					setDrafts(result.drafts as Draft[]);
					setActiveTone("professional");
				},
				onError: (err) => {
					setProblem(
						err instanceof Error
							? err.message
							: "Could not generate drafts",
					);
				},
			},
		);
	};

	const hasMessage = !!message;
	useEffect(() => {
		if (!open) {
			// A failed attempt is retried the next time the window opens.
			if (!drafts) {
				requested.current = false;
			}
			return;
		}
		if (hasMessage && !drafts && !requested.current) {
			requested.current = true;
			runGenerate();
		}
	}, [open, hasMessage, messageId]);

	const activeDraft = drafts?.find((d) => d.tone === activeTone) ?? null;
	const replyTo = message ? pickEmail(message.fromEmail, message.from) : "";

	const addMeetLink = (
		start: Date,
		durationMinutes: number,
		provider: MeetingProvider,
	) => {
		if (!message) {
			return;
		}
		if (start.getTime() <= Date.now()) {
			toast.error("Pick a meeting time in the future.");
			return;
		}
		const providerLabel = MEETING_PROVIDER_LABEL[provider];
		const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
		createMeeting.mutate(
			{
				provider,
				summary: message.subject
					? `Meeting: ${message.subject}`
					: "Meeting",
				startIso: start.toISOString(),
				endIso: end.toISOString(),
				attendees: replyTo ? [replyTo] : undefined,
			},
			{
				onSuccess: (result) => {
					if (result.status === "ok") {
						setMeetLink(result.meeting.meetLink);
						toast.success(`${providerLabel} link created`);
					} else if (result.status === "needsReconnect") {
						toast.error(MEETING_RECONNECT_HINT[provider]);
					} else if (result.status === "serviceDisabled") {
						toast.error(
							"Google Calendar API is disabled for this project.",
						);
					} else {
						toast.error(
							`Could not create a ${providerLabel} link.`,
						);
					}
				},
				onError: () =>
					toast.error(`Could not create a ${providerLabel} link.`),
			},
		);
	};

	const handleUse = () => {
		if (!activeDraft || !message) {
			return;
		}
		const subject = message.subject?.toLowerCase().startsWith("re:")
			? message.subject
			: `Re: ${message.subject ?? ""}`.trim();
		const body = meetLink
			? `${activeDraft.body}\n\nJoin the meeting: ${meetLink}`
			: activeDraft.body;
		onUseDraft({ to: replyTo, subject, body });
	};

	// Drafts stay here while the window is closed, so reopening keeps them.
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="ai-mode-rim max-w-2xl gap-0 rounded-[28px] border-0 p-[1.5px] shadow-[0_50px_90px_-40px_rgba(15,12,40,0.55)]">
				<AiRimStyles />
				<div className="flex max-h-[85vh] flex-col overflow-hidden rounded-[26.5px] bg-card">
					<div className="flex shrink-0 items-center gap-3 px-6 pt-6 pr-14">
						<span className="flex size-11 items-center justify-center rounded-full bg-[#f7f7f7] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_8px_18px_-10px_rgba(20,20,50,0.35)] ring-1 ring-black/[0.06]">
							<AiMark />
						</span>
						<div className="min-w-0 flex-1">
							<DialogTitle className="bg-gradient-to-r from-foreground via-foreground/80 to-foreground/40 bg-clip-text font-medium text-transparent text-xl tracking-[-0.02em]">
								AI reply
							</DialogTitle>
							<DialogDescription className="truncate text-muted-foreground text-xs">
								{message?.subject
									? `Replying to “${message.subject}”`
									: "Replying to the open email"}
							</DialogDescription>
						</div>
					</div>

					<div className="min-h-[360px] flex-1 overflow-y-auto p-6">
						{drafts && activeDraft && !generate.isPending ? (
							<Results
								intent={intent}
								activeDraft={activeDraft}
								activeTone={activeTone}
								replyTo={replyTo}
								meetLink={meetLink}
								isCreatingMeet={createMeeting.isPending}
								onAddMeet={addMeetLink}
								onToneChange={setActiveTone}
								onRegenerate={runGenerate}
								onUse={handleUse}
							/>
						) : problem && !generate.isPending ? (
							<RetryState
								problem={problem}
								onRetry={runGenerate}
							/>
						) : (
							<LoadingState />
						)}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}

function RetryState({
	problem,
	onRetry,
}: {
	problem: string;
	onRetry: () => void;
}) {
	return (
		<div className="flex min-h-[320px] flex-col items-center justify-center gap-5 text-center">
			<p className="max-w-sm text-muted-foreground text-sm">{problem}</p>
			<AiModeButton onClick={onRetry}>Try again</AiModeButton>
		</div>
	);
}

function LoadingState() {
	const [step, setStep] = useState(0);

	// Advance the checklist while the request is in flight. Caps at the last
	// step so it keeps spinning until the real result arrives.
	useEffect(() => {
		const id = setInterval(() => {
			setStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1));
		}, 700);
		return () => clearInterval(id);
	}, []);

	return (
		<output className="flex min-h-[320px] flex-col justify-center gap-6">
			<div className="space-y-3">
				{["w-11/12", "w-full", "w-10/12", "w-full", "w-7/12"].map(
					(width, index) => (
						<span
							key={index}
							className={cn(
								"block h-3 animate-pulse rounded-full bg-gradient-to-r from-muted via-primary/15 to-muted",
								width,
							)}
							style={{ animationDelay: `${index * 120}ms` }}
						/>
					),
				)}
			</div>
			<p className="flex items-center justify-center gap-2 text-muted-foreground text-sm">
				<AiMark className="size-4" />
				{LOADING_STEPS[step]}…
			</p>
		</output>
	);
}

function Results({
	intent,
	activeDraft,
	activeTone,
	replyTo,
	meetLink,
	isCreatingMeet,
	onAddMeet,
	onToneChange,
	onRegenerate,
	onUse,
}: {
	intent: string | null;
	activeDraft: Draft;
	activeTone: Tone;
	replyTo: string;
	meetLink: string | null;
	isCreatingMeet: boolean;
	onAddMeet: (
		start: Date,
		durationMinutes: number,
		provider: MeetingProvider,
	) => void;
	onToneChange: (tone: Tone) => void;
	onRegenerate: () => void;
	onUse: () => void;
}) {
	const confidenceColor =
		activeDraft.confidence === "high"
			? "text-emerald-600"
			: activeDraft.confidence === "medium"
				? "text-amber-600"
				: "text-muted-foreground";

	return (
		<div className="flex h-full flex-col gap-3.5">
			{intent && (
				<div className="rounded-2xl bg-muted/50 px-5 py-3.5">
					<p className="mb-1 font-medium text-[11px] text-muted-foreground">
						Detected intent
					</p>
					<p className="text-xs leading-relaxed text-foreground">
						{intent}
					</p>
				</div>
			)}

			{/* Segmented tone control */}
			<div className="flex gap-1 rounded-full bg-muted/70 p-1">
				{TONES.map((tone) => (
					<button
						key={tone}
						type="button"
						onClick={() => onToneChange(tone)}
						className={cn(
							"flex-1 rounded-full px-2 py-2 font-medium text-[13px] transition-all",
							activeTone === tone
								? "bg-card text-foreground shadow-[0_6px_14px_-8px_rgba(20,20,50,0.4)]"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{TONE_LABEL[tone]}
					</button>
				))}
			</div>

			{/* Draft card */}
			<div className="overflow-hidden rounded-2xl border border-border/70 bg-background shadow-[0_24px_40px_-34px_rgba(20,20,50,0.45)]">
				<div className="flex items-center justify-between border-border/70 border-b px-5 py-3">
					<span className="text-xs font-bold text-foreground">
						{TONE_LABEL[activeDraft.tone]}
					</span>
					<span
						className={cn(
							"inline-flex items-center gap-1.5 text-[10px] font-semibold",
							confidenceColor,
						)}
					>
						<span className="size-1.5 rounded-full bg-current" />
						{CONFIDENCE_LABEL[activeDraft.confidence]}
					</span>
				</div>
				<p className="whitespace-pre-wrap px-5 py-4 text-[14px] text-foreground leading-[1.75]">
					{activeDraft.body}
				</p>
				<div className="flex items-center justify-between gap-2 border-border/70 border-t px-5 py-2.5 text-[11px] text-muted-foreground">
					<span className="rounded-full bg-muted px-2 py-0.5">
						~{wordCount(activeDraft.body)} words
					</span>
					<span className="truncate">
						{replyTo ? `To: ${replyTo}` : "Add a recipient"}
					</span>
				</div>
			</div>

			{/* Google Meet: create a link and attach it to the reply */}
			{meetLink ? (
				<div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary-soft/50 px-3 py-2">
					<VideoIcon className="size-4 shrink-0 text-primary" />
					<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
						{meetLink.replace(/^https?:\/\//, "")}
					</span>
					<span className="shrink-0 text-[10px] font-semibold text-primary">
						Attached
					</span>
				</div>
			) : (
				<MeetPicker onCreate={onAddMeet} isCreating={isCreatingMeet} />
			)}

			<div className="mt-auto flex items-center gap-3 pt-2">
				<Button
					variant="outline"
					className="h-11 gap-2 rounded-full px-5"
					onClick={onRegenerate}
				>
					<RefreshCwIcon className="size-4" />
					Regenerate
				</Button>
				<button
					type="button"
					onClick={onUse}
					className="h-11 flex-1 rounded-full bg-gradient-to-b from-[#2a2c3a] to-[#0e0f17] font-medium text-sm text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_28px_-16px_rgba(10,10,30,0.8)] transition-transform hover:-translate-y-px"
				>
					Use this draft
				</button>
			</div>
		</div>
	);
}

/**
 * "Add meeting link" control: a button that expands into a provider (Google Meet
 * or Zoom) + date/time + duration picker so the user chooses the platform and
 * when the meeting is scheduled.
 */
function MeetPicker({
	onCreate,
	isCreating,
}: {
	onCreate: (
		start: Date,
		durationMinutes: number,
		provider: MeetingProvider,
	) => void;
	isCreating: boolean;
}) {
	const [open, setOpen] = useState(false);
	const [provider, setProvider] = useState<MeetingProvider>("google");
	// Default the meeting to one hour from now.
	const [at, setAt] = useState(() =>
		toDatetimeLocalValue(new Date(Date.now() + 60 * 60 * 1000)),
	);
	const [duration, setDuration] = useState<number>(30);

	if (!open) {
		return (
			<button
				type="button"
				onClick={() => setOpen(true)}
				className="flex w-full items-center justify-center gap-2 rounded-full border border-border border-dashed px-3 py-2.5 font-medium text-[13px] text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
			>
				<VideoIcon className="size-4" />
				Add meeting link
			</button>
		);
	}

	return (
		<div className="space-y-2 rounded-lg border border-primary/30 bg-primary-soft/40 p-3">
			<p className="flex items-center gap-2 text-xs font-semibold text-primary-deep">
				<VideoIcon className="size-3.5" />
				Schedule meeting
			</p>
			<div className="flex gap-0.5 rounded-full border border-border bg-muted p-0.5">
				{MEETING_PROVIDERS.map((p) => (
					<button
						key={p}
						type="button"
						onClick={() => setProvider(p)}
						className={cn(
							"flex-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-colors",
							provider === p
								? "bg-background text-primary shadow-sm"
								: "text-muted-foreground hover:text-foreground",
						)}
					>
						{MEETING_PROVIDER_SHORT[p]}
					</button>
				))}
			</div>
			<input
				type="datetime-local"
				aria-label="Meeting date and time"
				value={at}
				min={toDatetimeLocalValue(new Date())}
				onChange={(e) => setAt(e.target.value)}
				className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground outline-none"
			/>
			<select
				aria-label="Meeting duration"
				value={duration}
				onChange={(e) => setDuration(Number(e.target.value))}
				className="w-full rounded border border-border bg-background px-2 py-1 text-xs text-foreground outline-none"
			>
				{MEETING_DURATIONS.map((minutes) => (
					<option key={minutes} value={minutes}>
						{minutes} minutes
					</option>
				))}
			</select>
			<div className="flex items-center gap-2">
				<Button
					variant="outline"
					size="sm"
					className="flex-1"
					onClick={() => setOpen(false)}
					disabled={isCreating}
				>
					Cancel
				</Button>
				<Button
					size="sm"
					className="flex-1 gap-2"
					disabled={isCreating || !at}
					onClick={() => onCreate(new Date(at), duration, provider)}
				>
					{isCreating ? (
						<Loader2Icon className="size-3.5 animate-spin" />
					) : (
						<VideoIcon className="size-3.5" />
					)}
					{isCreating ? "Creating…" : "Create link"}
				</Button>
			</div>
		</div>
	);
}
