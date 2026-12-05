/** WhatsApp-style timestamp: time today, "Yesterday", weekday this week, else date. */
export function formatChatTime(iso: string, now = new Date()): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) {
		return "";
	}
	const startOfDay = (d: Date) =>
		new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
	if (days <= 0) {
		return date.toLocaleTimeString(undefined, {
			hour: "numeric",
			minute: "2-digit",
		});
	}
	if (days === 1) {
		return "Yesterday";
	}
	if (days < 7) {
		return date.toLocaleDateString(undefined, { weekday: "long" });
	}
	return date.toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
		year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
	});
}

/** Day separator label inside a conversation. */
export function formatDayLabel(iso: string, now = new Date()): string {
	const label = formatChatTime(iso, now);
	if (/\d{1,2}:\d{2}/.test(label)) {
		return "Today";
	}
	return label;
}

export function formatTime(iso: string): string {
	return new Date(iso).toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
}
