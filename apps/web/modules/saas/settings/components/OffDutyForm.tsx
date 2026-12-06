"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Switch } from "@repo/ui/components/switch";
import { Textarea } from "@repo/ui/components/textarea";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, PlaneIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

interface Settings {
	enabled: boolean;
	subject: string;
	body: string;
	startsAt: string | null;
	endsAt: string | null;
	includeReturnDate: boolean;
	replyTo: "everyone" | "contacts";
	cooldownHours: number;
	timeZone: string;
}

const COOLDOWNS = [
	{ hours: 12, label: "12 hours" },
	{ hours: 24, label: "1 day" },
	{ hours: 72, label: "3 days" },
	{ hours: 168, label: "1 week" },
];

/** ISO → value for <input type="datetime-local"> (browser local time). */
const toLocalInput = (iso: string | null) => {
	if (!iso) {
		return "";
	}
	const d = new Date(iso);
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

/**
 * Settings → Off duty. While on, anyone who emails you gets one automatic
 * "I'm away" reply (per sender, per cooldown). Never sent to newsletters,
 * mailing lists, no-reply addresses or other auto-replies.
 */
export function OffDutyForm() {
	const queryClient = useQueryClient();
	const query = useQuery(orpc.offDuty.get.queryOptions());
	const saved = query.data?.settings as Settings | undefined;
	const [draft, setDraft] = useState<Settings | null>(null);

	useEffect(() => {
		if (saved) {
			setDraft((d) => d ?? saved);
		}
	}, [saved]);

	const mutation = useMutation(
		orpc.offDuty.update.mutationOptions({
			onSuccess: (data) => {
				queryClient.setQueryData(orpc.offDuty.get.queryKey(), data);
				setDraft(data.settings as Settings);
			},
			onError: (e) => toast.error(e.message || "Could not save"),
		}),
	);

	if (query.isLoading || !draft || !saved) {
		return (
			<div className="flex justify-center py-16">
				<Loader2Icon className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}

	const set = (patch: Partial<Settings>) => setDraft({ ...draft, ...patch });
	const dirty =
		JSON.stringify({ ...draft, enabled: 0 }) !==
		JSON.stringify({ ...saved, enabled: 0 });
	const active = query.data?.active ?? false;
	const waiting = draft.enabled && !active;

	function toggle(enabled: boolean) {
		const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
		mutation.mutate(
			{
				...payload(draft as Settings),
				enabled,
				timeZone: tz || (draft as Settings).timeZone,
			},
			{
				onSuccess: () =>
					toast.success(
						enabled ? "Off duty is on" : "Off duty is off",
					),
			},
		);
	}

	return (
		<div className="flex flex-col gap-4">
			<section
				className={cn(
					"flex items-center justify-between gap-4 rounded-xl border p-4",
					draft.enabled
						? "border-primary/40 bg-primary/5"
						: "bg-card",
				)}
			>
				<div className="flex items-center gap-3">
					<div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
						<PlaneIcon className="size-5" />
					</div>
					<div>
						<div className="font-semibold text-sm">Off duty</div>
						<div className="text-muted-foreground text-xs">
							{!draft.enabled
								? "Replies automatically while you're away"
								: waiting
									? "Scheduled — starts at the date below"
									: "On — senders get your automatic reply"}
						</div>
					</div>
				</div>
				<Switch
					checked={draft.enabled}
					disabled={mutation.isPending}
					onCheckedChange={toggle}
				/>
			</section>

			<Section title="Message">
				<label
					htmlFor="off-duty-subject"
					className="flex flex-col gap-1 text-sm"
				>
					Subject
					<Input
						id="off-duty-subject"
						value={draft.subject}
						maxLength={200}
						placeholder="Out of office"
						onChange={(e) => set({ subject: e.target.value })}
					/>
					<span className="text-muted-foreground text-xs">
						Sent as “Automatic reply: &lt;their subject&gt;”.
					</span>
				</label>
				<label
					htmlFor="off-duty-body"
					className="flex flex-col gap-1 text-sm"
				>
					Reply message
					<Textarea
						id="off-duty-body"
						rows={6}
						value={draft.body}
						maxLength={5000}
						placeholder="Thanks for your email. I'm on leave and will get back to you when I return."
						onChange={(e) => set({ body: e.target.value })}
					/>
				</label>
			</Section>

			<Section title="How long are you away?">
				<div className="grid gap-3 sm:grid-cols-2">
					<label
						htmlFor="off-duty-from"
						className="flex flex-col gap-1 text-sm"
					>
						From
						<Input
							id="off-duty-from"
							type="datetime-local"
							value={toLocalInput(draft.startsAt)}
							onChange={(e) =>
								set({
									startsAt: fromLocalInput(e.target.value),
								})
							}
						/>
					</label>
					<label
						htmlFor="off-duty-until"
						className="flex flex-col gap-1 text-sm"
					>
						Until
						<Input
							id="off-duty-until"
							type="datetime-local"
							value={toLocalInput(draft.endsAt)}
							onChange={(e) =>
								set({ endsAt: fromLocalInput(e.target.value) })
							}
						/>
					</label>
				</div>
				<p className="text-muted-foreground text-xs">
					Leave empty to stay off duty until you switch it off. It
					turns itself off at the end date.
				</p>
				<Row
					label="Mention my return date"
					hint="Adds “I will be back on …” to the reply"
				>
					<Switch
						checked={draft.includeReturnDate}
						disabled={!draft.endsAt}
						onCheckedChange={(v) => set({ includeReturnDate: v })}
					/>
				</Row>
			</Section>

			<Section title="Who gets a reply">
				<div className="flex flex-wrap gap-2">
					{(
						[
							["everyone", "Everyone"],
							["contacts", "Only my contacts"],
						] as const
					).map(([id, label]) => (
						<button
							key={id}
							type="button"
							onClick={() => set({ replyTo: id })}
							className={cn(
								"rounded-full border px-3 py-1.5 text-sm",
								draft.replyTo === id
									? "border-primary bg-primary/10 text-primary"
									: "text-muted-foreground",
							)}
						>
							{label}
						</button>
					))}
				</div>
				<div className="flex flex-col gap-1 text-sm">
					Reply to the same person again after
					<div className="flex flex-wrap gap-2">
						{COOLDOWNS.map((c) => (
							<button
								key={c.hours}
								type="button"
								onClick={() => set({ cooldownHours: c.hours })}
								className={cn(
									"rounded-full border px-3 py-1.5 text-sm",
									draft.cooldownHours === c.hours
										? "border-primary bg-primary/10 text-primary"
										: "text-muted-foreground",
								)}
							>
								{c.label}
							</button>
						))}
					</div>
				</div>
				<p className="text-muted-foreground text-xs">
					Newsletters, mailing lists, no-reply addresses and other
					automatic replies never get an answer.
				</p>
			</Section>

			<div className="flex justify-end">
				<Button
					disabled={!dirty || mutation.isPending}
					onClick={() =>
						mutation.mutate(payload(draft), {
							onSuccess: () => toast.success("Saved"),
						})
					}
				>
					{mutation.isPending && (
						<Loader2Icon className="mr-2 size-4 animate-spin" />
					)}
					Save changes
				</Button>
			</div>
		</div>
	);
}

function payload(s: Settings) {
	return {
		subject: s.subject,
		body: s.body,
		startsAt: s.startsAt,
		endsAt: s.endsAt,
		includeReturnDate: s.includeReturnDate,
		replyTo: s.replyTo,
		cooldownHours: s.cooldownHours,
	};
}

function Section({ title, children }: { title: string; children: ReactNode }) {
	return (
		<section className="flex flex-col gap-3 rounded-xl border bg-card p-4">
			<h2 className="font-semibold text-sm">{title}</h2>
			{children}
		</section>
	);
}

function Row({
	label,
	hint,
	children,
}: {
	label: string;
	hint?: string;
	children: ReactNode;
}) {
	return (
		<div className="flex items-center justify-between gap-4">
			<div>
				<div className="text-sm">{label}</div>
				{hint && (
					<div className="text-muted-foreground text-xs">{hint}</div>
				)}
			</div>
			{children}
		</div>
	);
}
