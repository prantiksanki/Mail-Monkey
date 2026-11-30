/**
 * Email identity rules for the conversational inbox.
 *
 * Three identifiers are deliberately kept apart:
 * - an email ADDRESS is one sender identity (normalized, lower-case);
 * - a DOMAIN may represent an organization (google.com → "Google");
 * - a provider THREAD id is an actual email thread and is never derived here.
 *
 * Grouping is conservative: personal-mailbox domains (gmail.com, outlook.com…)
 * are never merged into one "organization" — each such address is its own
 * person — and only a small curated alias list merges different domains.
 */

/** Consumer mailbox providers: addresses here belong to individuals. */
const PERSONAL_DOMAINS = new Set([
	"gmail.com",
	"googlemail.com",
	"yahoo.com",
	"yahoo.co.in",
	"yahoo.co.uk",
	"ymail.com",
	"rocketmail.com",
	"outlook.com",
	"outlook.in",
	"hotmail.com",
	"hotmail.co.uk",
	"live.com",
	"live.in",
	"msn.com",
	"icloud.com",
	"me.com",
	"mac.com",
	"aol.com",
	"proton.me",
	"protonmail.com",
	"pm.me",
	"gmx.com",
	"gmx.de",
	"gmx.net",
	"mail.com",
	"yandex.com",
	"yandex.ru",
	"zohomail.com",
	"zohomail.in",
	"rediffmail.com",
	"qq.com",
	"163.com",
	"126.com",
	"tutanota.com",
	"fastmail.com",
	"hey.com",
]);

/**
 * Second-level public suffixes, so "amazon.co.uk" groups as "amazon.co.uk"
 * rather than "co.uk". Covers the common ccTLD patterns.
 */
const MULTI_PART_SUFFIXES = new Set([
	"co.uk",
	"org.uk",
	"ac.uk",
	"gov.uk",
	"co.in",
	"net.in",
	"org.in",
	"ac.in",
	"edu.in",
	"gov.in",
	"res.in",
	"firm.in",
	"gen.in",
	"ind.in",
	"com.au",
	"net.au",
	"org.au",
	"edu.au",
	"gov.au",
	"co.nz",
	"co.jp",
	"ne.jp",
	"or.jp",
	"co.kr",
	"com.br",
	"com.cn",
	"com.sg",
	"com.mx",
	"com.tr",
	"co.za",
	"com.hk",
	"com.tw",
	"co.id",
	"com.my",
	"com.ph",
	"com.pk",
	"com.bd",
	"com.ng",
	"com.eg",
	"com.ar",
]);

/**
 * Curated cross-domain merges for the same brand (country sites, mail-only
 * domains). Anything not listed stays separate — ambiguous cases are better
 * left unmerged than merged wrongly.
 */
const DOMAIN_ALIASES: Record<string, string> = {
	"amazon.in": "amazon.com",
	"amazon.co.uk": "amazon.com",
	"amazon.de": "amazon.com",
	"amazon.ca": "amazon.com",
	"amazon.com.au": "amazon.com",
	"amazon.co.jp": "amazon.com",
	"amazonses.com": "amazon.com",
	"facebookmail.com": "facebook.com",
	"linkedin.com": "linkedin.com",
	"mail.instagram.com": "instagram.com",
	"accounts.google.com": "google.com",
	"googleplay.com": "google.com",
	"microsoftonline.com": "microsoft.com",
	"githubusercontent.com": "github.com",
};

/** Display names for well-known organizations (keyed by canonical domain). */
const KNOWN_NAMES: Record<string, string> = {
	"google.com": "Google",
	"youtube.com": "YouTube",
	"amazon.com": "Amazon",
	"microsoft.com": "Microsoft",
	"linkedin.com": "LinkedIn",
	"github.com": "GitHub",
	"gitlab.com": "GitLab",
	"facebook.com": "Facebook",
	"instagram.com": "Instagram",
	"x.com": "X",
	"twitter.com": "X",
	"apple.com": "Apple",
	"netflix.com": "Netflix",
	"spotify.com": "Spotify",
	"paypal.com": "PayPal",
	"stripe.com": "Stripe",
	"supabase.com": "Supabase",
	"vercel.com": "Vercel",
	"slack.com": "Slack",
	"notion.so": "Notion",
	"openai.com": "OpenAI",
	"anthropic.com": "Anthropic",
	"zoom.us": "Zoom",
	"uber.com": "Uber",
	"swiggy.in": "Swiggy",
	"zomato.com": "Zomato",
	"flipkart.com": "Flipkart",
	"myntra.com": "Myntra",
	"paytm.com": "Paytm",
	"phonepe.com": "PhonePe",
	"groww.in": "Groww",
	"zerodha.com": "Zerodha",
	"blablacar.com": "BlaBlaCar",
	"unstop.com": "Unstop",
	"unstop.news": "Unstop",
};

export interface Identity {
	/** Lower-cased address, or "" when none could be parsed. */
	normalizedEmail: string;
	displayName: string | null;
	/** Full domain of the address (e.g. "accounts.google.com"). */
	domain: string;
}

export interface OrganizationKey {
	/** Stable per-mailbox key: "domain:google.com" or "person:a@gmail.com". */
	key: string;
	kind: "organization" | "person";
	/** Canonical registrable domain for organizations, null for people. */
	domain: string | null;
}

const ANGLE_ADDRESS = /<\s*([^<>\s]+@[^<>\s]+)\s*>/;
const BARE_ADDRESS = /([^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+)/;

/**
 * Parses one address header value ("Name <a@b.com>", "a@b.com",
 * "\"Last, First\" <a@b.com>") into a normalized identity.
 */
export function parseIdentity(raw: string, fallbackEmail?: string): Identity {
	const value = (raw ?? "").trim();
	const address = (
		value.match(ANGLE_ADDRESS)?.[1] ??
		value.match(BARE_ADDRESS)?.[1] ??
		fallbackEmail ??
		""
	)
		.trim()
		.replace(/^mailto:/i, "")
		.replace(/[.,;]+$/, "");
	const normalizedEmail = address.toLowerCase();
	let displayName: string | null = value
		.replace(ANGLE_ADDRESS, "")
		.trim()
		.replace(/^["']+|["']+$/g, "")
		.trim();
	if (
		!displayName ||
		displayName.toLowerCase() === normalizedEmail ||
		displayName.includes("@")
	) {
		displayName = null;
	}
	const at = normalizedEmail.lastIndexOf("@");
	return {
		normalizedEmail: at > 0 ? normalizedEmail : "",
		displayName,
		domain: at > 0 ? normalizedEmail.slice(at + 1) : "",
	};
}

/** First address in a recipient list ("a@x.com, B <b@y.com>"). */
export function firstRecipient(raw: string): Identity {
	const parts = (raw ?? "").split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
	for (const part of parts) {
		const identity = parseIdentity(part);
		if (identity.normalizedEmail) {
			return identity;
		}
	}
	return parseIdentity(raw ?? "");
}

/** "mail.accounts.google.com" → "google.com"; "x.amazon.co.uk" → "amazon.co.uk". */
export function registrableDomain(domain: string): string {
	const labels = domain
		.toLowerCase()
		.replace(/\.$/, "")
		.split(".")
		.filter(Boolean);
	if (labels.length <= 2) {
		return labels.join(".");
	}
	const lastTwo = labels.slice(-2).join(".");
	return MULTI_PART_SUFFIXES.has(lastTwo)
		? labels.slice(-3).join(".")
		: lastTwo;
}

export function isPersonalDomain(domain: string): boolean {
	const d = domain.toLowerCase();
	return (
		PERSONAL_DOMAINS.has(d) || PERSONAL_DOMAINS.has(registrableDomain(d))
	);
}

/** Canonical organization domain after curated aliases. */
export function canonicalDomain(domain: string): string {
	const d = domain.toLowerCase();
	return (
		DOMAIN_ALIASES[d] ??
		DOMAIN_ALIASES[registrableDomain(d)] ??
		registrableDomain(d)
	);
}

export function organizationKeyFor(identity: Identity): OrganizationKey {
	if (!identity.normalizedEmail) {
		return { key: "person:unknown", kind: "person", domain: null };
	}
	if (isPersonalDomain(identity.domain)) {
		return {
			key: `person:${identity.normalizedEmail}`,
			kind: "person",
			domain: null,
		};
	}
	const domain = canonicalDomain(identity.domain);
	return { key: `domain:${domain}`, kind: "organization", domain };
}

/**
 * Human-readable organization name. Prefers a curated name, then the casing
 * a sender uses in its display name ("LinkedIn Job Alerts" → "LinkedIn"),
 * then the capitalized domain label.
 */
export function organizationName(
	org: OrganizationKey,
	displayNames: Array<string | null>,
	email?: string,
): string {
	if (org.kind === "person") {
		const name = displayNames.find((n) => n?.trim());
		if (name) {
			return name.trim();
		}
		return email?.split("@")[0] || "Unknown sender";
	}
	const domain = org.domain ?? "";
	const known = KNOWN_NAMES[domain];
	if (known) {
		return known;
	}
	const label = domain.split(".")[0] ?? domain;
	for (const name of displayNames) {
		const word = name?.trim().split(/[\s|\-–—:,]+/)[0];
		if (word && word.toLowerCase() === label.toLowerCase()) {
			return word;
		}
	}
	return label ? label.charAt(0).toUpperCase() + label.slice(1) : domain;
}
