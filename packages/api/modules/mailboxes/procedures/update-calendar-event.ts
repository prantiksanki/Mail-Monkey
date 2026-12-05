import { ORPCError } from "@orpc/server";
import { z } from "zod";
import { protectedProcedure } from "../../../orpc/procedures";
import {
	classifyCalendarError,
	deleteCalendarEvent,
	updateCalendarEvent,
} from "../lib/calendar-client";
import { verifyMailboxOwnership } from "../lib/ownership";
import { eventExtrasInput } from "./create-calendar-event";

function calendarFailure(error: unknown): never {
	const result = classifyCalendarError(error);
	if (result.status === "needsReconnect") {
		throw new ORPCError("FORBIDDEN", {
			message:
				"Calendar access isn't granted. Reconnect this mailbox to allow it.",
		});
	}
	if (result.status === "serviceDisabled") {
		throw new ORPCError("PRECONDITION_FAILED", {
			message: "The calendar service isn't enabled for this account.",
		});
	}
	throw new ORPCError("INTERNAL_SERVER_ERROR", {
		message: "The calendar couldn't be updated. Try again.",
	});
}

function requireGoogle(provider: string) {
	if (provider !== "GOOGLE") {
		throw new ORPCError("BAD_REQUEST", {
			message: "Editing events is available for Google calendars only.",
		});
	}
}

/** Edits an event in the mailbox's Google Calendar (fields given only). */
export const updateCalendarEventProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/calendar/events/{eventId}",
		tags: ["Mailboxes"],
		summary: "Update a calendar event",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			/** For a repeating event pass the series id to edit every occurrence. */
			eventId: z.string().min(1).max(1024),
			summary: z.string().min(1).max(300).optional(),
			description: z.string().max(4000).optional(),
			startIso: z.string().datetime({ offset: true }).optional(),
			endIso: z.string().datetime({ offset: true }).optional(),
			startDate: z.string().date().optional(),
			endDate: z.string().date().optional(),
			...eventExtrasInput,
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		requireGoogle(mailbox.provider);
		if (
			!!input.startIso !== !!input.endIso ||
			!!input.startDate !== !!input.endDate
		) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Give both the start and the end.",
			});
		}
		const { mailboxId: _m, eventId, ...patch } = input;
		try {
			return {
				event: await updateCalendarEvent(
					mailbox.accountId,
					eventId,
					patch,
				),
			};
		} catch (error) {
			calendarFailure(error);
		}
	});

/** Deletes an event (a series id deletes every occurrence). */
export const deleteCalendarEventProcedure = protectedProcedure
	.route({
		method: "POST",
		path: "/mailboxes/{mailboxId}/calendar/events/{eventId}/delete",
		tags: ["Mailboxes"],
		summary: "Delete a calendar event",
	})
	.input(
		z.object({
			mailboxId: z.string(),
			eventId: z.string().min(1).max(1024),
		}),
	)
	.handler(async ({ input, context }) => {
		const mailbox = await verifyMailboxOwnership(
			input.mailboxId,
			context.user.id,
		);
		requireGoogle(mailbox.provider);
		try {
			await deleteCalendarEvent(mailbox.accountId, input.eventId);
			return { success: true };
		} catch (error) {
			calendarFailure(error);
		}
	});
