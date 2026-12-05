/**
 * Notification preferences → what a push looks like. Pure (no I/O) so the
 * rules are unit-tested. Muting only affects notifications — it never blocks
 * a sender or marks mail read.
 */

export interface NotificationPrefs {
	enabled: boolean;
	newEmail: boolean;
	importantOnly: boolean;
	calendarReminders: boolean;
	ruleAlerts: boolean;
	sound: boolean;
	soundName: string;
	vibration: boolean;
	/** "full" | "sender" | "minimal" */
	preview: string;
	quietHoursEnabled: boolean;
	quietStart: string;
	quietEnd: string;
	timeZone: string;
	mutedSenders: string[];
	mutedCategories: string[];
}

export const DEFAULT_PREFS: NotificationPrefs = {
	enabled: true,
	newEmail: true,
	importantOnly: false,
	calendarReminders: true,
	ruleAlerts: false,
	sound: true,
	soundName: "default",
	vibration: true,
	preview: "full",
	quietHoursEnabled: false,
	quietStart: "22:00",
	quietEnd: "07:00",
	timeZone: "UTC",
	mutedSenders: [],
	mutedCategories: [],
};

export type PushKind = "new_email" | "calendar" | "rules";

/** Android channels the app creates; the server picks one per message. */
export const CHANNELS = {
	soundVibrate: "new_mail",
	sound: "new_mail_sound",
	vibrate: "new_mail_vibrate",
	silent: "new_mail_silent",
} as const;

function minutesOf(hhmm: string): number | null {
	const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
	if (!m) {
		return null;
	}
	const h = Number(m[1]);
	const min = Number(m[2]);
	return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Minutes since midnight at `now` in an IANA timezone (UTC if unknown). */
export function localMinutes(now: Date, timeZone: string): number {
	try {
		const parts = new Intl.DateTimeFormat("en-GB", {
			timeZone,
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23",
		}).formatToParts(now);
		const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
		const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
		return h * 60 + m;
	} catch {
		return now.getUTCHours() * 60 + now.getUTCMinutes();
	}
}

/** Inside quiet hours? Windows may cross midnight (22:00 → 07:00). */
export function inQuietHours(prefs: NotificationPrefs, now: Date): boolean {
	if (!prefs.quietHoursEnabled) {
		return false;
	}
	const start = minutesOf(prefs.quietStart);
	const end = minutesOf(prefs.quietEnd);
	if (start === null || end === null || start === end) {
		return false;
	}
	const t = localMinutes(now, prefs.timeZone);
	return start < end ? t >= start && t < end : t >= start || t < end;
}

export interface EmailFacts {
	fromEmail: string;
	labelIds: string[];
	/** AI category (PRIMARY, PROMOTION…) if known. */
	category?: string | null;
	/** Values a rule label can appear as (names and provider ids). */
	labelNames?: string[];
}

export interface PushDecision {
	send: boolean;
	/** Quiet hours: delivered without sound or vibration. */
	silent: boolean;
	channelId: string;
}

/** Whether (and how) to notify, from the user's preferences. */
export function decidePush(
	prefs: NotificationPrefs,
	kind: PushKind,
	now: Date,
	email?: EmailFacts,
): PushDecision {
	const no = { send: false, silent: false, channelId: CHANNELS.silent };
	if (!prefs.enabled) {
		return no;
	}
	if (kind === "new_email") {
		if (!prefs.newEmail || !email) {
			return no;
		}
		if (prefs.importantOnly && !email.labelIds.includes("IMPORTANT")) {
			return no;
		}
		if (prefs.mutedSenders.includes(email.fromEmail.toLowerCase())) {
			return no;
		}
		const keys = new Set<string>([
			...(email.category ? [`category:${email.category}`] : []),
			...(email.labelNames ?? []).map((l) => `label:${l}`),
		]);
		if (prefs.mutedCategories.some((c) => keys.has(c))) {
			return no;
		}
	}
	if (kind === "calendar" && !prefs.calendarReminders) {
		return no;
	}
	if (kind === "rules" && !prefs.ruleAlerts) {
		return no;
	}
	const silent = inQuietHours(prefs, now);
	const sound = !silent && prefs.sound && prefs.soundName !== "none";
	const vibrate = !silent && prefs.vibration;
	const channelId = sound
		? vibrate
			? CHANNELS.soundVibrate
			: CHANNELS.sound
		: vibrate
			? CHANNELS.vibrate
			: CHANNELS.silent;
	return { send: true, silent, channelId };
}

/** Notification text for the chosen preview level. */
export function previewContent(
	prefs: Pick<NotificationPrefs, "preview">,
	content: {
		title: string;
		body: string;
		senderName: string;
		subject: string;
	},
): { title: string; body: string } {
	if (prefs.preview === "minimal") {
		return {
			title: "New email",
			body: "You have a new email in Mail Monkey.",
		};
	}
	if (prefs.preview === "sender") {
		return {
			title: content.title,
			body: content.subject || "(no subject)",
		};
	}
	return { title: content.title, body: content.body };
}
