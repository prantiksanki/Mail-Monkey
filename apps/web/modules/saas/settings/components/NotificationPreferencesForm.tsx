"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Switch } from "@repo/ui/components/switch";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, XIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";

interface Prefs {
	enabled: boolean;
	newEmail: boolean;
	importantOnly: boolean;
	calendarReminders: boolean;
	ruleAlerts: boolean;
	sound: boolean;
	soundName: "default" | "none";
	vibration: boolean;
	preview: "full" | "sender" | "minimal";
	quietHoursEnabled: boolean;
	quietStart: string;
	quietEnd: string;
	timeZone: string;
	mutedSenders: string[];
	mutedCategories: string[];
}

const PREVIEWS = [
	{ id: "full", label: "Full", hint: "Sender, subject and preview" },
	{ id: "sender", label: "Sender only", hint: "Sender and subject" },
	{ id: "minimal", label: "Minimal", hint: "“You have a new email”" },
] as const;

/** AI categories (CategoryLabel); PRIMARY is never offered for muting. */
const CATEGORIES = ["PROMOTION", "SOCIAL", "NEWSLETTER"] as const;

/**
 * Profile → Settings → Notifications. One set of preferences per account,
 * used by every phone (and shown identically in the mobile app). Muting only
 * silences notifications; the mail is still received, synced and processed.
 */
export function NotificationPreferencesForm() {
	const queryClient = useQueryClient();
	const query = useQuery(orpc.push.preferences.queryOptions());
	const [mutedInput, setMutedInput] = useState("");
	const prefs = query.data?.preferences as Prefs | undefined;

	const mutation = useMutation(
		orpc.push.updatePreferences.mutationOptions({
			onSuccess: (data) => {
				queryClient.setQueryData(orpc.push.preferences.queryKey(), {
					configured: query.data?.configured ?? false,
					preferences: data.preferences,
				});
			},
			onError: (e) => {
				toast.error(e.message || "Could not save");
				void query.refetch();
			},
		}),
	);

	// First visit: store this browser's timezone so quiet hours are local.
	useEffect(() => {
		const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
		if (prefs && prefs.timeZone === "UTC" && tz && tz !== "UTC") {
			mutation.mutate({ timeZone: tz });
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [prefs?.timeZone]);

	if (query.isLoading) {
		return (
			<div className="flex justify-center py-16">
				<Loader2Icon className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}
	if (!prefs) {
		return (
			<p className="py-8 text-center text-muted-foreground text-sm">
				Notification settings could not be loaded.
			</p>
		);
	}

	function save(patch: Partial<Prefs>) {
		queryClient.setQueryData(orpc.push.preferences.queryKey(), {
			configured: query.data?.configured ?? false,
			preferences: { ...(prefs as Prefs), ...patch },
		});
		mutation.mutate(patch);
	}

	const off = !prefs.enabled;

	return (
		<div className="flex flex-col gap-4">
			{!query.data?.configured && (
				<p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
					Push delivery isn’t set up on this server yet. Your choices
					are saved and apply as soon as it is.
				</p>
			)}
			<p className="text-muted-foreground text-sm">
				These settings apply to the Mail Monkey app on all your phones.
				Turn notifications on for a phone in the app (Profile → Push
				notifications).
			</p>

			<Section title="Notifications">
				<Row
					label="Allow notifications"
					hint="Master switch for every notification"
				>
					<Switch
						checked={prefs.enabled}
						onCheckedChange={(v) => save({ enabled: v })}
					/>
				</Row>
			</Section>

			<Section title="What to notify" disabled={off}>
				<Row label="New emails">
					<Switch
						checked={prefs.newEmail}
						onCheckedChange={(v) => save({ newEmail: v })}
					/>
				</Row>
				<Row
					label="Important emails only"
					hint="Only mail Gmail marks as important"
				>
					<Switch
						checked={prefs.importantOnly}
						disabled={!prefs.newEmail}
						onCheckedChange={(v) => save({ importantOnly: v })}
					/>
				</Row>
				<Row label="Calendar reminders">
					<Switch
						checked={prefs.calendarReminders}
						onCheckedChange={(v) => save({ calendarReminders: v })}
					/>
				</Row>
				<Row label="Rule alerts" hint="When your rules act on new mail">
					<Switch
						checked={prefs.ruleAlerts}
						onCheckedChange={(v) => save({ ruleAlerts: v })}
					/>
				</Row>
			</Section>

			<Section title="Sound and vibration" disabled={off}>
				<Row label="Sound">
					<Switch
						checked={prefs.sound}
						onCheckedChange={(v) => save({ sound: v })}
					/>
				</Row>
				<Row
					label="Notification sound"
					hint="Phone’s default or silent"
				>
					<select
						className="rounded-md border bg-background px-2 py-1 text-sm"
						value={prefs.soundName}
						disabled={!prefs.sound}
						onChange={(e) =>
							save({
								soundName: e.target.value as Prefs["soundName"],
							})
						}
					>
						<option value="default">System default</option>
						<option value="none">None</option>
					</select>
				</Row>
				<Row label="Vibration">
					<Switch
						checked={prefs.vibration}
						onCheckedChange={(v) => save({ vibration: v })}
					/>
				</Row>
			</Section>

			<Section title="Preview" disabled={off}>
				<div className="grid gap-2 sm:grid-cols-3">
					{PREVIEWS.map((p) => (
						<button
							key={p.id}
							type="button"
							onClick={() => save({ preview: p.id })}
							className={cn(
								"rounded-lg border p-3 text-left",
								prefs.preview === p.id
									? "border-primary bg-primary/10"
									: "hover:bg-muted",
							)}
						>
							<div className="font-medium text-sm">{p.label}</div>
							<div className="text-muted-foreground text-xs">
								{p.hint}
							</div>
						</button>
					))}
				</div>
			</Section>

			<Section title="Quiet hours" disabled={off}>
				<Row
					label="Quiet hours"
					hint="Notifications arrive silently; mail is still processed"
				>
					<Switch
						checked={prefs.quietHoursEnabled}
						onCheckedChange={(v) => save({ quietHoursEnabled: v })}
					/>
				</Row>
				<div className="flex flex-wrap items-center gap-2 text-sm">
					From
					<Input
						type="time"
						className="w-32"
						value={prefs.quietStart}
						disabled={!prefs.quietHoursEnabled}
						onChange={(e) =>
							e.target.value &&
							save({ quietStart: e.target.value })
						}
					/>
					to
					<Input
						type="time"
						className="w-32"
						value={prefs.quietEnd}
						disabled={!prefs.quietHoursEnabled}
						onChange={(e) =>
							e.target.value && save({ quietEnd: e.target.value })
						}
					/>
					<span className="text-muted-foreground text-xs">
						({prefs.timeZone})
					</span>
				</div>
			</Section>

			<Section title="Muted senders" disabled={off}>
				<p className="text-muted-foreground text-xs">
					No notifications from these addresses. They are not blocked
					— their mail still appears in your chats.
				</p>
				<form
					className="flex gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						const email = mutedInput.trim().toLowerCase();
						if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
							toast.error("Enter an email address");
							return;
						}
						save({
							mutedSenders: [
								...new Set([...prefs.mutedSenders, email]),
							],
						});
						setMutedInput("");
					}}
				>
					<Input
						value={mutedInput}
						placeholder="name@example.com"
						onChange={(e) => setMutedInput(e.target.value)}
					/>
					<Button type="submit" variant="secondary">
						Mute
					</Button>
				</form>
				<div className="flex flex-wrap gap-2">
					{prefs.mutedSenders.map((email) => (
						<Chip
							key={email}
							label={email}
							onRemove={() =>
								save({
									mutedSenders: prefs.mutedSenders.filter(
										(e) => e !== email,
									),
								})
							}
						/>
					))}
				</div>
			</Section>

			<Section title="Muted categories" disabled={off}>
				<div className="flex flex-wrap gap-2">
					{CATEGORIES.map((c) => {
						const key = `category:${c}`;
						const muted = prefs.mutedCategories.includes(key);
						return (
							<button
								key={c}
								type="button"
								onClick={() =>
									save({
										mutedCategories: muted
											? prefs.mutedCategories.filter(
													(k) => k !== key,
												)
											: [...prefs.mutedCategories, key],
									})
								}
								className={cn(
									"rounded-full border px-3 py-1 text-xs capitalize",
									muted && "border-primary bg-primary/10",
								)}
							>
								{muted ? "🔕 " : ""}
								{c.toLowerCase()}
							</button>
						);
					})}
				</div>
			</Section>
		</div>
	);
}

function Section({
	title,
	disabled,
	children,
}: {
	title: string;
	disabled?: boolean;
	children: ReactNode;
}) {
	return (
		<section
			className={cn(
				"flex flex-col gap-3 rounded-xl border bg-card p-4",
				disabled && "pointer-events-none opacity-50",
			)}
		>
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

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
	return (
		<span className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs">
			{label}
			<button
				type="button"
				aria-label={`Unmute ${label}`}
				onClick={onRemove}
			>
				<XIcon className="size-3" />
			</button>
		</span>
	);
}
