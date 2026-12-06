export const startOfDay = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const startOfMonth = (date: Date) =>
	new Date(date.getFullYear(), date.getMonth(), 1);

export const addMonths = (date: Date, months: number) =>
	new Date(date.getFullYear(), date.getMonth() + months, 1);

export const addDays = (date: Date, days: number) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** `YYYY-MM-DD` in local time. */
export const dateKey = (date: Date) =>
	`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const isSameDay = (a: Date, b: Date) => dateKey(a) === dateKey(b);

export const isSameMonth = (a: Date, b: Date) =>
	a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/** Six whole weeks that cover the month. */
export function monthGrid(month: Date, weekStartsOn: 0 | 1): Date[] {
	const first = startOfMonth(month);
	const lead = (first.getDay() - weekStartsOn + 7) % 7;
	const start = addDays(first, -lead);
	return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function weekdayNames(locale: string | undefined, weekStartsOn: 0 | 1) {
	const short = new Intl.DateTimeFormat(locale, { weekday: "short" });
	const long = new Intl.DateTimeFormat(locale, { weekday: "long" });
	return Array.from({ length: 7 }, (_, index) => {
		// 4 January 1970 was a Sunday.
		const date = new Date(1970, 0, 4 + weekStartsOn + index);
		return { short: short.format(date), long: long.format(date) };
	});
}
