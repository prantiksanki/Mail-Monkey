/**
 * Turns the events the server returns into entries on the calendar grid, and a
 * new entry from the grid back into what Google Calendar expects.
 */

export interface ServerEvent {
	id: string;
	summary: string | null;
	start: string | null;
	end: string | null;
	location: string | null;
	description?: string | null;
	htmlLink?: string | null;
	isAllDay: boolean;
}

export const EVENT_COLORS = [
	"accent",
	"success",
	"warning",
	"danger",
	"info",
	"pink",
	"teal",
] as const;

export type EventColor = (typeof EVENT_COLORS)[number];

export function eventColor(title: string): EventColor {
	let hash = 0;
	for (let i = 0; i < title.length; i++) {
		hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
	}
	return EVENT_COLORS[hash % EVENT_COLORS.length] ?? "accent";
}

export interface GridEvent {
	id: string;
	title: string;
	date: Date;
	time?: string;
	endTime?: string;
	location?: string;
	description?: string;
	link?: string;
	tone: EventColor;
}

/** The longest stretch a single event is repeated over. */
const MAX_SPAN_DAYS = 62;

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** All-day dates are calendar days, so they are read in local time. */
function parseDate(value: string): Date {
	const day = value.match(DATE_ONLY);
	return day
		? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
		: new Date(value);
}

const startOfDay = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const toDateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const formatTime = (date: Date) =>
	date.toLocaleTimeString([], {
		hour: "2-digit",
		minute: "2-digit",
		hour12: false,
	});

const plainText = (html: string) =>
	html
		.replace(/<br\s*\/?>|<\/p>/gi, " ")
		.replace(/<[^>]+>/g, "")
		.replace(/&nbsp;/g, " ")
		.replace(/&amp;/g, "&")
		.replace(/\s+/g, " ")
		.trim();

/** One entry per day the event covers, so multi-day events show on each. */
export function toGridEvents(events: readonly ServerEvent[]): GridEvent[] {
	return events.flatMap((event) => {
		if (!event.start) {
			return [];
		}
		const start = parseDate(event.start);
		const end = event.end ? parseDate(event.end) : start;
		const first = startOfDay(start);
		// An all-day end date, and an end at exactly midnight, are exclusive.
		const lastMoment =
			end.getTime() > start.getTime()
				? new Date(end.getTime() - 1)
				: start;
		const last = startOfDay(lastMoment);

		const days: Date[] = [];
		for (
			let day = first;
			day <= last && days.length < MAX_SPAN_DAYS;
			day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
		) {
			days.push(day);
		}

		return days.map((day, index) => ({
			id: `${event.id}:${index}`,
			title: event.summary ?? "Untitled event",
			date: day,
			time: event.isAllDay || index > 0 ? undefined : formatTime(start),
			endTime:
				event.isAllDay || days.length > 1 || !event.end
					? undefined
					: formatTime(end),
			location: event.location ?? undefined,
			description: event.description
				? plainText(event.description)
				: undefined,
			link: event.htmlLink ?? undefined,
			tone: eventColor(event.summary ?? "Untitled event"),
		}));
	});
}

export interface NewEntry {
	title: string;
	date: Date;
	time?: string;
	description?: string;
	durationMinutes?: number;
}

/** No time means an all-day event; Google's all-day end date is exclusive. */
export function toCreateInput(mailboxId: string, entry: NewEntry) {
	const base = {
		mailboxId,
		summary: entry.title,
		...(entry.description ? { description: entry.description } : {}),
	};
	const { date } = entry;
	if (!entry.time) {
		return {
			...base,
			allDay: true as const,
			startDate: toDateKey(date),
			endDate: toDateKey(
				new Date(
					date.getFullYear(),
					date.getMonth(),
					date.getDate() + 1,
				),
			),
		};
	}
	const [hours = 0, minutes = 0] = entry.time.split(":").map(Number);
	const start = new Date(
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		hours,
		minutes,
	);
	const end = new Date(
		start.getTime() + (entry.durationMinutes ?? 60) * 60_000,
	);
	return {
		...base,
		startIso: start.toISOString(),
		endIso: end.toISOString(),
	};
}
