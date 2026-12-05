import { describe, expect, it } from "vitest";
import {
	canonicalDomain,
	firstRecipient,
	organizationKeyFor,
	organizationName,
	parseIdentity,
	registrableDomain,
} from "./identity";

describe("parseIdentity", () => {
	it("normalizes name-and-address forms", () => {
		expect(parseIdentity("Google <No-Reply@Accounts.Google.com>")).toEqual({
			normalizedEmail: "no-reply@accounts.google.com",
			displayName: "Google",
			domain: "accounts.google.com",
		});
		expect(parseIdentity('"Doe, Jane" <jane@acme.io>').displayName).toBe(
			"Doe, Jane",
		);
		expect(parseIdentity("bob@x.org").displayName).toBeNull();
	});

	it("falls back to the stored address and handles junk", () => {
		expect(parseIdentity("Weird", "a@b.com").normalizedEmail).toBe(
			"a@b.com",
		);
		expect(parseIdentity("").normalizedEmail).toBe("");
	});

	it("takes the first valid recipient", () => {
		expect(
			firstRecipient('"Last, First" <first@acme.io>, other@x.com')
				.normalizedEmail,
		).toBe("first@acme.io");
	});
});

describe("organization grouping", () => {
	it("groups subdomains of one organization", () => {
		const keys = [
			"Google <no-reply@accounts.google.com>",
			"Google Gemini <gemini-noreply@google.com>",
			"Google Security <security@mail.google.com>",
		].map((v) => organizationKeyFor(parseIdentity(v)).key);
		expect(new Set(keys)).toEqual(new Set(["domain:google.com"]));
	});

	it("never merges unrelated personal addresses on the same provider", () => {
		const a = organizationKeyFor(parseIdentity("user1@gmail.com"));
		const b = organizationKeyFor(parseIdentity("user2@gmail.com"));
		expect(a.kind).toBe("person");
		expect(a.key).not.toBe(b.key);
	});

	it("keeps different organizations separate", () => {
		expect(organizationKeyFor(parseIdentity("x@github.com")).key).not.toBe(
			organizationKeyFor(parseIdentity("x@gitlab.com")).key,
		);
	});

	it("handles multi-part suffixes and curated brand aliases", () => {
		expect(registrableDomain("orders.amazon.co.uk")).toBe("amazon.co.uk");
		expect(canonicalDomain("orders.amazon.co.uk")).toBe("amazon.com");
		expect(canonicalDomain("shipment.amazon.in")).toBe("amazon.com");
		expect(registrableDomain("upes.ac.in")).toBe("upes.ac.in");
	});

	it("names organizations sensibly", () => {
		const org = organizationKeyFor(parseIdentity("jobs@e.linkedin.com"));
		expect(organizationName(org, ["LinkedIn Job Alerts"])).toBe("LinkedIn");
		const acme = organizationKeyFor(parseIdentity("hi@acmecorp.io"));
		expect(organizationName(acme, ["AcmeCorp Team"])).toBe("AcmeCorp");
		expect(organizationName(acme, [null])).toBe("Acmecorp");
		const person = organizationKeyFor(
			parseIdentity("Laksh <laksh@gmail.com>"),
		);
		expect(organizationName(person, ["Laksh"])).toBe("Laksh");
		expect(organizationName(person, [null], "laksh@gmail.com")).toBe(
			"laksh",
		);
	});
});
