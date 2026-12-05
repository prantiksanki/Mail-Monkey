"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import { orpcClient } from "@shared/lib/orpc-client";
import { useMutation } from "@tanstack/react-query";
import { SparklesIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";

const TONES = [
	{ key: "professional", label: "Professional" },
	{ key: "friendly", label: "Friendly" },
	{ key: "formal", label: "Formal" },
	{ key: "concise", label: "Concise" },
	{ key: "detailed", label: "Detailed" },
] as const;

type Tone = (typeof TONES)[number]["key"];

interface DraftFields {
	to: string;
	subject: string;
	body: string;
}

/**
 * "AI draft" for a new email: describe what to say and pick a tone; the AI
 * fills in the subject and message (still editable). Picking another tone
 * rewrites the current message. Nothing is ever sent from here.
 */
export function AiDraftPanel({
	getFields,
	onDraft,
}: {
	getFields: () => DraftFields;
	onDraft: (draft: { subject: string; body: string }) => void;
}) {
	const id = useId();
	const [instruction, setInstruction] = useState("");
	const [tone, setTone] = useState<Tone>("professional");

	const write = useMutation({
		mutationFn: async (
			mode: { kind: "draft" } | { kind: "tone"; tone: Tone },
		) => {
			const fields = getFields();
			if (mode.kind === "tone") {
				return orpcClient.ai.rewriteEmail({
					tone: mode.tone,
					subject: fields.subject,
					body: fields.body,
				});
			}
			return orpcClient.ai.draftEmail({
				tone,
				instruction,
				to: fields.to || undefined,
				subject: fields.subject || undefined,
				body: fields.body || undefined,
			});
		},
		onSuccess: (result) =>
			onDraft({ subject: result.subject, body: result.body }),
		onError: (error) =>
			toast.error(
				error instanceof Error
					? error.message
					: "Couldn't write the draft",
			),
	});

	return (
		<div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
			<p className="flex items-center gap-1.5 font-medium text-sm">
				<SparklesIcon className="size-4 text-primary" />
				AI draft
			</p>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor={`${id}-instruction`}>
					What should the email say?
				</Label>
				<Textarea
					id={`${id}-instruction`}
					rows={2}
					value={instruction}
					placeholder="e.g. Ask for the project report by Friday"
					onChange={(e) => setInstruction(e.target.value)}
				/>
			</div>
			<div className="flex flex-col gap-1.5">
				<span className="text-muted-foreground text-xs">Tone</span>
				<div className="flex flex-wrap gap-1.5">
					{TONES.map((t) => (
						<button
							key={t.key}
							type="button"
							disabled={write.isPending}
							onClick={() => {
								setTone(t.key);
								// With a message written, a new tone rewrites it right away.
								if (getFields().body.trim()) {
									write.mutate({ kind: "tone", tone: t.key });
								}
							}}
							className={cn(
								"rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-60",
								tone === t.key
									? "border-primary bg-primary text-primary-foreground"
									: "bg-card hover:bg-muted",
							)}
						>
							{t.label}
						</button>
					))}
				</div>
			</div>
			<Button
				type="button"
				variant="secondary"
				loading={write.isPending}
				onClick={() => {
					if (!instruction.trim()) {
						toast.info("Tell the AI what the email should say.");
						return;
					}
					write.mutate({ kind: "draft" });
				}}
			>
				<SparklesIcon className="mr-1.5 size-4" />
				Write with AI
			</Button>
		</div>
	);
}
