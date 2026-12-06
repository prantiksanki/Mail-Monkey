/**
 * Off-duty auto-reply decisions. Pure (no DB, provider or AI imports) so the
 * rules that keep an out-of-office from misfiring — loops, newsletters,
 * old mail — are unit-tested.
 */

import { parseSender } from "../../mailboxes/lib/email-signals";

export interface OffDutyConfig {
	enabled: boolean;
	subject: string;
	body: string;
	startsAt: Date | null;
	endsAt: Date | null;
	includeReturnDate: boolean;
	replyTo: "everyone" | "contacts";
	cooldownHours: number;
	timeZone: string;
	activatedAt: Date | null;
}

export interface IncomingForOffDuty {
	from: string;
	fromEmail: string;
	subject: string;
	date: Date;
	labelIds: string[];
	headers: Record<string, string>;
}

/** Gmail's automatic classification of bulk / non-personal mail. */
const BULK_LABELS = [
	"CATEGORY_PROMOTIONS",
	"CATEGORY_SOCIAL",
	"CATEGORY_UPDATES",
	"CATEGORY_FORUMS",
	"SPAM",
	"TRASH",
	"DRAFT",
	"SENT",
];

const AUTO_SUBJECT =
	/^\s*(auto(matic)?(\s+reply)?\s*[:-]|out of (the )?office|automatic reply|undeliverable|delivery (status|failure)|mail delivery|returned mail|failure notice)/i;

/** Mail that arrived longer ago than this is never answered (e.g. a re-sync). */
const MAX_AGE_MS = 24 * 3_600_000;

const header = (h: Record<string, string>, name: string) => {
	const key = Object.keys(h).find((k) => k.toLowerCase() === name);
	return key ? (h[key] ?? "").trim() : "";
};

/** Is the off-duty period running at `now`? */
export function isOffDutyActive(
	config: Pick<OffDutyConfig, "enabled" | "startsAt" | "endsAt">,
	now: Date,
): boolean {
	if (!config.enabled) {
		return false;
	}
	if (config.startsAt && now < config.startsAt) {
		return false;
	}
	if (config.endsAt && now >= config.endsAt) {
		return false;
	}
	return true;
}

export type SkipReason =
	| "inactive"
	| "self"
	| "automated"
	| "bulk"
	| "auto-reply"
	| "old"
	| "before-activation"
	| "not-a-contact";

/**
 * Should this email get the automatic reply? Returns the reason it must NOT,
 * or null to proceed. Never answers machines, mailing lists, other
 * auto-replies, or the user's own address — that is how reply loops start.
 */
export function offDutySkipReason(
	email: IncomingForOffDuty,
	mailboxEmail: string,
	config: OffDutyConfig,
	now: Date,
	isKnownContact: boolean,
): SkipReason | null {
	if (!isOffDutyActive(config, now)) {
		return "inactive";
	}
	const sender = parseSender(email.from, email.fromEmail);
	if (!sender.address || sender.address === mailboxEmail.toLowerCase()) {
		return "self";
	}
	if (sender.isAutomated) {
		return "automated";
	}
	const autoSubmitted = header(email.headers, "auto-submitted");
	if (
		(autoSubmitted && autoSubmitted.toLowerCase() !== "no") ||
		header(email.headers, "x-auto-response-suppress") ||
		header(email.headers, "list-id") ||
		header(email.headers, "list-unsubscribe") ||
		/^(bulk|list|junk)$/i.test(header(email.headers, "precedence")) ||
		email.labelIds.some((l) => BULK_LABELS.includes(l))
	) {
		return autoSubmitted ? "auto-reply" : "bulk";
	}
	if (AUTO_SUBJECT.test(email.subject)) {
		return "auto-reply";
	}
	const age = now.getTime() - email.date.getTime();
	if (age > MAX_AGE_MS) {
		return "old";
	}
	if (config.activatedAt && email.date < config.activatedAt) {
		return "before-activation";
	}
	if (config.startsAt && email.date < config.startsAt) {
		return "before-activation";
	}
	if (config.replyTo === "contacts" && !isKnownContact) {
		return "not-a-contact";
	}
	return null;
}

const formatDate = (date: Date, timeZone: string) => {
	try {
		return new Intl.DateTimeFormat("en-GB", {
			dateStyle: "long",
			timeZone,
		}).format(date);
	} catch {
		return date.toDateString();
	}
};

/** The reply's subject and plain-text body. */
export function buildOffDutyReply(
	config: Pick<
		OffDutyConfig,
		"subject" | "body" | "endsAt" | "includeReturnDate" | "timeZone"
	>,
	originalSubject: string,
): { subject: string; body: string } {
	const base = config.subject.trim() || "Out of office";
	const original = originalSubject.replace(/^(re|fwd?):\s*/i, "").trim();
	const subject = `Automatic reply: ${original || base}`.slice(0, 200);
	const lines = [
		config.body.trim() ||
			"Thank you for your email. I am currently out of the office and will reply when I am back.",
	];
	if (config.includeReturnDate && config.endsAt) {
		lines.push(
			`I will be back on ${formatDate(config.endsAt, config.timeZone)}.`,
		);
	}
	return { subject, body: lines.join("\n\n") };
}
