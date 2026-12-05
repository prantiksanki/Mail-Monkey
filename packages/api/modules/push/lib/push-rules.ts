/**
 * Which emails deserve a "new email" push, and what it says. Pure so the
 * rules are unit-tested.
 */

/** Only mail that arrived recently — never history being backfilled. */
export const PUSH_MAX_AGE_MS = 48 * 60 * 60 * 1000;
/** A burst (e.g. after the phone was offline) is capped per sync. */
export const MAX_PUSHES_PER_SYNC = 5;

export interface PushCandidate {
	id: string;
	fromEmail: string;
	labelIds: string[];
	date: Date;
}

/**
 * New, unread, incoming inbox mail from someone else that isn't blocked and
 * is recent. Sent mail, drafts, spam/trash, already-read mail (e.g. opened in
 * Gmail) and old mail are skipped.
 */
export function shouldPush(
	email: PushCandidate,
	ctx: { mailboxEmail: string; blocked: Set<string>; now: number },
): boolean {
	const labels = new Set(email.labelIds);
	if (
		!labels.has("INBOX") ||
		!labels.has("UNREAD") ||
		labels.has("SENT") ||
		labels.has("DRAFT") ||
		labels.has("SPAM") ||
		labels.has("TRASH")
	) {
		return false;
	}
	const from = email.fromEmail.toLowerCase();
	if (from === ctx.mailboxEmail.toLowerCase() || ctx.blocked.has(from)) {
		return false;
	}
	return ctx.now - email.date.getTime() <= PUSH_MAX_AGE_MS;
}

/** Display name for the sender: custom name, then derived names, then From. */
export function senderDisplayName(input: {
	senderCustomName?: string | null;
	orgCustomName?: string | null;
	senderDisplayName?: string | null;
	orgName?: string | null;
	from: string;
	fromEmail: string;
}): string {
	const fromName = input.from
		.replace(/<[^>]*>/, "")
		.replace(/"/g, "")
		.trim();
	return (
		input.senderCustomName ||
		input.orgCustomName ||
		input.senderDisplayName ||
		input.orgName ||
		fromName ||
		input.fromEmail
	);
}

function clip(text: string, max: number) {
	const clean = text.replace(/\s+/g, " ").trim();
	return clean.length <= max
		? clean
		: `${clean.slice(0, max - 1).trimEnd()}…`;
}

/** "New email from Render" / "<subject> — <short preview>". */
export function pushContent(input: {
	senderName: string;
	subject: string;
	preview: string;
}) {
	const subject = clip(input.subject || "(no subject)", 90);
	const preview = clip(input.preview, 120);
	return {
		title: clip(`New email from ${input.senderName}`, 70),
		body:
			preview && preview !== subject ? `${subject}\n${preview}` : subject,
	};
}
