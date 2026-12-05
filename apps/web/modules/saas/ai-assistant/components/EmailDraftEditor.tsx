"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import { orpcClient } from "@shared/lib/orpc-client";
import { useMutation } from "@tanstack/react-query";
import { Loader2Icon, SendIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

/** Tools whose confirmation card is an editable email draft. */
export const EDITABLE_DRAFT_TOOLS = new Set([
	"sendEmail",
	"scheduleEmail",
	"replyToEmail",
]);

export interface DraftEdit {
	to?: string;
	subject?: string;
	body?: string;
}

const TONES = [
	{ key: "professional", label: "Professional" },
	{ key: "friendly", label: "Friendly" },
	{ key: "formal", label: "Formal" },
	{ key: "concise", label: "Concise" },
	{ key: "detailed", label: "Detailed" },
] as const;

type Tone = (typeof TONES)[number]["key"];

const emailSchema = z.string().trim().email();

/**
 * The assistant's drafted email as an editable form: recipient, subject and
 * text can be changed, or rewritten in a tone. Nothing is sent until the
 * user presses Send/Schedule — the edits travel with that approval.
 */
export function EmailDraftEditor({
	toolName,
	input,
	scheduledLabel,
	onCancel,
	onConfirm,
}: {
	toolName: string;
	input: Record<string, unknown>;
	scheduledLabel?: string;
	onCancel: () => void;
	onConfirm: (edit: DraftEdit) => void;
}) {
	const isReply = toolName === "replyToEmail";
	const fieldId = useId();
	const original = {
		to: String(input.to ?? ""),
		subject: String(input.subject ?? ""),
		body: String(input.body ?? ""),
	};
	const [to, setTo] = useState(original.to);
	const [subject, setSubject] = useState(original.subject);
	const [body, setBody] = useState(original.body);
	const [tone, setTone] = useState<Tone | null>(null);
	const [error, setError] = useState<string | null>(null);

	const rewrite = useMutation({
		mutationFn: (next: Tone) =>
			orpcClient.ai.rewriteEmail({
				tone: next,
				subject: isReply ? "" : subject,
				body,
			}),
		onSuccess: (result, next) => {
			setTone(next);
			setBody(result.body);
			if (!isReply && result.subject) {
				setSubject(result.subject);
			}
		},
		onError: (err) =>
			toast.error(
				err instanceof Error ? err.message : "Couldn't rewrite",
			),
	});

	const confirm = () => {
		if (!isReply && !emailSchema.safeParse(to).success) {
			setError("Enter a valid recipient email address");
			return;
		}
		if (!body.trim() || (!isReply && !subject.trim())) {
			setError(
				isReply ? "The reply is empty" : "Add a subject and a message",
			);
			return;
		}
		const edit: DraftEdit = {};
		if (!isReply && to.trim().toLowerCase() !== original.to.toLowerCase()) {
			edit.to = to.trim().toLowerCase();
		}
		if (!isReply && subject.trim() !== original.subject) {
			edit.subject = subject.trim();
		}
		if (body.trim() !== original.body.trim()) {
			edit.body = body.trim();
		}
		onConfirm(edit);
	};

	return (
		<div className="flex w-full max-w-[90%] flex-col gap-2.5 rounded-xl border border-primary/30 bg-primary-soft/60 p-3 text-left">
			<p className="font-medium text-foreground text-xs">
				{isReply
					? "Reply — edit before sending"
					: toolName === "scheduleEmail"
						? `Scheduled email${scheduledLabel ? ` · ${scheduledLabel}` : ""} — edit before confirming`
						: "Email — edit before sending"}
			</p>
			{!isReply && (
				<>
					<div className="flex flex-col gap-1">
						<Label
							htmlFor={`${fieldId}-to`}
							className="text-muted-foreground text-xs"
						>
							To
						</Label>
						<Input
							id={`${fieldId}-to`}
							value={to}
							type="email"
							onChange={(e) => {
								setTo(e.target.value);
								setError(null);
							}}
							className="h-9 bg-card text-foreground text-sm"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<Label
							htmlFor={`${fieldId}-subject`}
							className="text-muted-foreground text-xs"
						>
							Subject
						</Label>
						<Input
							id={`${fieldId}-subject`}
							value={subject}
							onChange={(e) => {
								setSubject(e.target.value);
								setError(null);
							}}
							className="h-9 bg-card text-foreground text-sm"
						/>
					</div>
				</>
			)}
			<div className="flex flex-col gap-1">
				<Label
					htmlFor={`${fieldId}-message`}
					className="text-muted-foreground text-xs"
				>
					Message
				</Label>
				<Textarea
					id={`${fieldId}-message`}
					value={body}
					rows={7}
					onChange={(e) => {
						setBody(e.target.value);
						setError(null);
					}}
					className="bg-card text-foreground text-sm"
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<span className="text-muted-foreground text-xs">Tone</span>
				<div className="flex flex-wrap gap-1.5">
					{TONES.map((t) => (
						<button
							key={t.key}
							type="button"
							disabled={rewrite.isPending}
							onClick={() => rewrite.mutate(t.key)}
							className={cn(
								"flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors disabled:opacity-60",
								tone === t.key
									? "border-primary bg-primary text-primary-foreground"
									: "bg-card hover:bg-muted",
							)}
						>
							{rewrite.isPending &&
								rewrite.variables === t.key && (
									<Loader2Icon className="size-3 animate-spin" />
								)}
							{t.label}
						</button>
					))}
				</div>
			</div>
			{error && <p className="text-destructive text-xs">{error}</p>}
			<div className="flex justify-end gap-2">
				<Button size="sm" variant="outline" onClick={onCancel}>
					Cancel
				</Button>
				<Button
					size="sm"
					onClick={confirm}
					disabled={rewrite.isPending}
				>
					<SendIcon className="mr-1.5 size-3.5" />
					{toolName === "scheduleEmail" ? "Schedule" : "Send"}
				</Button>
			</div>
		</div>
	);
}
