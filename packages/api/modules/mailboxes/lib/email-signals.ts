/**
 * Deterministic email parsing used by rules: who an email is really from, and
 * a precise provider search that collects every related message.
 *
 * Pure (no DB, provider or AI imports) so it is cheap to unit-test. Rules
 * lean on this before any AI call: a sender check is exact and repeatable,
 * where an AI answer is neither.
 */

import type { RuleCondition } from "../types";

/** Second-level suffixes where the registrable domain has three labels. */
const TWO_PART_TLDS = new Set([
	"co.uk",
	"org.uk",
	"ac.uk",
	"gov.uk",
	"co.in",
	"net.in",
	"org.in",
	"co.jp",
	"com.au",
	"net.au",
	"org.au",
	"co.nz",
	"com.br",
	"com.mx",
	"co.za",
	"com.sg",
	"com.hk",
	"com.tr",
]);

/** Local parts that mark an automated (non-human) sender. */
const AUTOMATED_LOCAL_PARTS =
	/^(no[-_.]?reply|do[-_.]?not[-_.]?reply|noreply|notifications?|notify|alerts?|security|accounts?|account[-_.]?security|mailer[-_.]?daemon|postmaster|bounce[sd]?|updates?|news(letter)?|info|support|billing|receipts?|orders?|team|hello)$/i;

export interface ParsedSender {
	/** Lower-cased address, "" when none could be found. */
	address: string;
	localPart: string;
	/** Full host, e.g. "accounts.google.com". */
	domain: string;
	/** Registrable domain, e.g. "google.com". */
	rootDomain: string;
	/** Brand label, e.g. "google". */
	brand: string;
	/** Display name with quotes/diacritics stripped, lower-cased. */
	displayName: string;
	isAutomated: boolean;
}

const stripDiacritics = (value: string) =>
	value.normalize("NFD").replace(/[̀-ͯ]/g, "");

export function rootDomainOf(domain: string): string {
	const labels = domain.toLowerCase().split(".").filter(Boolean);
	if (labels.length <= 2) {
		return labels.join(".");
	}
	const lastTwo = labels.slice(-2).join(".");
	return TWO_PART_TLDS.has(lastTwo) ? labels.slice(-3).join(".") : lastTwo;
}

/** Parses a `From` header value (and the already-extracted address if known). */
export function parseSender(from: string, fromEmail?: string): ParsedSender {
	const angle = from.match(/<([^>]+)>/);
	const raw = (fromEmail || angle?.[1] || from).trim().toLowerCase();
	const address = /^[^\s@]+@[^\s@]+$/.test(raw) ? raw : "";
	const at = address.lastIndexOf("@");
	const localPart = at > 0 ? address.slice(0, at) : "";
	const domain = at > 0 ? address.slice(at + 1) : "";
	const rootDomain = rootDomainOf(domain);
	const displayName = stripDiacritics(
		(angle ? from.slice(0, from.indexOf("<")) : "")
			.replace(/["']/g, "")
			.trim()
			.toLowerCase(),
	);
	return {
		address,
		localPart,
		domain,
		rootDomain,
		brand: rootDomain.split(".")[0] ?? "",
		displayName,
		isAutomated: AUTOMATED_LOCAL_PARTS.test(localPart),
	};
}

const tokenize = (value: string) =>
	stripDiacritics(value.toLowerCase())
		.split(/[^a-z0-9]+/)
		.filter(Boolean);

/**
 * Does this email come from `term`? `term` may be an address, a domain, a
 * "@domain", or a brand/name ("google", "LinkedIn"). Matching is on whole
 * tokens of the address, domain labels and display name, so "google" finds
 * accounts.google.com and "Google Security" but never "googleplex-fans.org"
 * by accident, and "ann" does not match "joanne@x.com".
 */
export function senderMatchesTerm(
	sender: ParsedSender,
	rawTerm: string,
): boolean {
	const term = rawTerm.trim().toLowerCase().replace(/^@/, "");
	if (!term || !sender.address) {
		return false;
	}
	if (term.includes("@")) {
		return sender.address === term;
	}
	if (term.includes(".")) {
		return sender.domain === term || sender.domain.endsWith(`.${term}`);
	}
	const wanted = tokenize(term);
	if (wanted.length === 0) {
		return false;
	}
	const haystack = new Set([
		...tokenize(sender.domain),
		...tokenize(sender.localPart),
		...tokenize(sender.displayName),
		sender.brand,
	]);
	return wanted.every((token) => haystack.has(token));
}

// ── Search-query building ───────────────────────────────────────────────────

/** One Gmail `from:` clause for a sender term (covers subdomains too). */
function fromClause(term: string): string | null {
	const t = term.trim().replace(/^@/, "");
	return !t || /["()s]/.test(t) ? null : `from:${t}`;
}

const quote = (value: string) => `"${value.replace(/"/g, "")}"`;

/**
 * A provider search that narrows to mail this rule's static sender/subject
 * conditions can possibly match, so a backfill collects ALL related mail
 * instead of sampling the newest few hundred. Returns undefined when the rule
 * can't be narrowed safely (AI-only rules, or an OR with an unbounded side).
 *
 * The result only ever NARROWS: every message is still run through the full
 * rule evaluation, so a too-wide query costs time but never wrong matches.
 */
export function buildRuleSearchQuery(
	condition: RuleCondition,
): string | undefined {
	const s = condition.static;
	if (!s) {
		return undefined;
	}
	const isOr = condition.conditionalOperator === "OR";

	const senderTerms = [...(s.from ? [s.from] : []), ...(s.fromAny ?? [])];
	const senderClauses = senderTerms
		.map(fromClause)
		.filter((c): c is string => Boolean(c));
	const sender =
		senderClauses.length > 1
			? `(${senderClauses.join(" OR ")})`
			: (senderClauses[0] ?? "");
	const subject = s.subject?.trim()
		? `subject:${quote(s.subject.trim())}`
		: "";
	const to =
		s.to?.trim() && !/["()\s]/.test(s.to.trim()) ? `to:${s.to.trim()}` : "";

	const parts = [sender, subject, to].filter(Boolean);
	if (parts.length === 0) {
		return undefined;
	}
	// With OR, a single static clause must not exclude mail the other side
	// could match, so the search is only used for AND rules (AI-only rules
	// have no static side to search on and fall through above).
	if (isOr) {
		return undefined;
	}
	return parts.join(" ");
}
