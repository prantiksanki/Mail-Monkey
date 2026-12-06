"use client";

import {
	toCreateInput,
	toGridEvents,
} from "@repo/api/modules/mailboxes/lib/calendar-grid";
import { config as authConfig } from "@repo/auth/config";
import { AsciiHeader } from "@repo/ui/components/ascii-header";
import { Button } from "@repo/ui/components/button";
import EventCalendar, {
	type CalendarEvent,
} from "@repo/ui/components/event-calendar";
import { linkSocial } from "@saas/auth/lib/link-social";
import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import { useCalendarEventsQuery } from "@saas/mailboxes/lib/rules-api";
import { useSelectedMailbox } from "@saas/mailboxes/lib/selected-mailbox-context";
import { orpcClient } from "@shared/lib/orpc-client";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarIcon, RefreshCwIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

export function CalendarPage() {
	// Dates depend on the viewer's time zone, so the grid renders in the browser.
	const [mounted, setMounted] = useState(false);
	useEffect(() => {
		setMounted(true);
	}, []);

	const [month, setMonth] = useState(() => {
		const now = new Date();
		return new Date(now.getFullYear(), now.getMonth(), 1);
	});

	const { selectedMailboxId } = useSelectedMailbox();
	const { data: mailboxes = [], isLoading: mailboxesLoading } =
		useMailboxesQuery();
	// A calendar belongs to one mailbox; "All mailboxes" falls back to the first.
	const mailbox =
		mailboxes.find((m) => m.id === selectedMailboxId) ?? mailboxes[0];

	// The six weeks the grid shows, starting on Sunday.
	const { timeMin, timeMax } = useMemo(() => {
		const start = new Date(month);
		start.setDate(start.getDate() - start.getDay());
		const end = new Date(start);
		end.setDate(end.getDate() + 41);
		end.setHours(23, 59, 59, 999);
		return { timeMin: start.toISOString(), timeMax: end.toISOString() };
	}, [month]);

	const queryClient = useQueryClient();
	const { data: calendarData, isLoading: calendarLoading } =
		useCalendarEventsQuery(mailbox?.id ?? null, { timeMin, timeMax });

	const needsReconnect = !calendarLoading && !!calendarData?.needsReconnect;
	const serviceDisabled = !calendarLoading && !!calendarData?.serviceDisabled;
	const calendarError = calendarLoading
		? null
		: (calendarData?.calendarError ?? null);

	const events = useMemo(
		() =>
			needsReconnect || serviceDisabled
				? []
				: toGridEvents(calendarData?.events ?? []),
		[calendarData, needsReconnect, serviceDisabled],
	);

	// Only Google calendars can be written to.
	const canAdd =
		mailbox?.provider === "GOOGLE" && !needsReconnect && !serviceDisabled;

	const handleReconnect = () => {
		const callbackURL = new URL(
			authConfig.mailboxes.defaultCallbackPath,
			window.location.origin,
		).toString();
		linkSocial({ provider: "google", callbackURL });
	};

	/** Saves to Google Calendar. Returns false so the form keeps its text. */
	const handleAdd = async (entry: CalendarEvent) => {
		if (!mailbox) {
			return false;
		}
		try {
			const result = await orpcClient.mailboxes.calendar.createEvent(
				toCreateInput(mailbox.id, entry),
			);
			if (result.status === "ok") {
				await queryClient.invalidateQueries({
					queryKey: ["calendar-events"],
				});
				toast.success("Added to Google Calendar");
				return true;
			}
			toast.error(
				result.status === "needsReconnect"
					? "Reconnect your Google account to add events."
					: result.status === "serviceDisabled"
						? "Google Calendar API is disabled for this project."
						: "Couldn't add the event to Google Calendar.",
			);
		} catch {
			toast.error("Couldn't add the event to Google Calendar.");
		}
		return false;
	};

	if (!mailboxesLoading && mailboxes.length === 0) {
		return (
			<div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
				<CalendarIcon className="size-12 text-foreground/30" />
				<h2 className="font-medium text-2xl">No mailbox connected</h2>
				<p className="text-foreground/60 text-sm">
					Connect a mailbox to see your calendar.
				</p>
			</div>
		);
	}

	return (
		<div className="relative isolate -mx-4 -my-6 flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-y-auto p-4 md:-m-8 md:h-screen md:p-5">
			<AsciiHeader />
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<h1 className="font-medium text-3xl tracking-[-0.025em]">
						Calendar
					</h1>
					<p className="mt-1 text-foreground/50 text-sm">
						{mailbox?.email}
					</p>
				</div>
				{calendarLoading && (
					<p
						className="flex items-center gap-2 text-foreground/50 text-sm"
						aria-live="polite"
					>
						<RefreshCwIcon className="size-3.5 animate-spin" />
						Loading events…
					</p>
				)}
			</div>

			{serviceDisabled && (
				<div className="mb-4 flex items-center gap-4 rounded-xl border border-border bg-muted px-4 py-3">
					<CalendarIcon className="size-4 shrink-0 text-foreground" />
					<p className="text-sm text-foreground">
						<span className="font-medium">
							Google Calendar API is disabled.
						</span>{" "}
						Enable it in the Google Cloud Console for this project.
					</p>
				</div>
			)}
			{calendarError && (
				<div className="mb-4 flex items-center gap-4 rounded-xl border border-border bg-muted px-4 py-3">
					<CalendarIcon className="size-4 shrink-0 text-foreground" />
					<p className="text-sm text-foreground">
						<span className="font-medium">
							Couldn't load your calendar.
						</span>{" "}
						{calendarError}
					</p>
				</div>
			)}
			{needsReconnect && (
				<div className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-border bg-muted px-4 py-3">
					<div className="flex items-center gap-3">
						<CalendarIcon className="size-4 shrink-0 text-foreground" />
						<p className="text-sm text-foreground">
							<span className="font-medium">
								Calendar access needed.
							</span>{" "}
							Reconnect your Google account to see events.
						</p>
					</div>
					<Button
						size="sm"
						variant="outline"
						onClick={handleReconnect}
						className="shrink-0 gap-1.5"
					>
						<RefreshCwIcon className="size-3.5" />
						Reconnect
					</Button>
				</div>
			)}

			{mounted && (
				<EventCalendar
					className="mors-event-calendar--fill"
					events={events}
					month={month}
					onMonthChange={setMonth}
					onEventAdd={handleAdd}
					weekStartsOn={0}
					readOnly={!canAdd}
					editable={false}
					showTones={false}
				/>
			)}
		</div>
	);
}
