import { describe, expect, it } from "vitest";
import {
	buildRuleSearchQuery,
	parseSender,
	rootDomainOf,
	senderMatchesTerm,
} from "./email-signals";

describe("parseSender", () => {
	it("splits a display name and address", () => {
		const s = parseSender(
			'"Google" <no-reply@accounts.google.com>',
			"no-reply@accounts.google.com",
		);
		expect(s.domain).toBe("accounts.google.com");
		expect(s.rootDomain).toBe("google.com");
		expect(s.brand).toBe("google");
		expect(s.displayName).toBe("google");
		expect(s.isAutomated).toBe(true);
	});
	it("handles two-part TLDs", () => {
		expect(rootDomainOf("mail.bank.co.uk")).toBe("bank.co.uk");
	});
	it("is not automated for a person", () => {
		expect(parseSender("Ann <ann@x.com>").isAutomated).toBe(false);
	});
});

describe("senderMatchesTerm", () => {
	const g = parseSender("Google <no-reply@accounts.google.com>");
	it("matches a brand across subdomains", () => {
		expect(senderMatchesTerm(g, "google")).toBe(true);
		expect(senderMatchesTerm(g, "google.com")).toBe(true);
		expect(senderMatchesTerm(g, "@google.com")).toBe(true);
		expect(senderMatchesTerm(g, "no-reply@accounts.google.com")).toBe(true);
	});
	it("does not match by accident", () => {
		expect(senderMatchesTerm(g, "oogle")).toBe(false);
		expect(senderMatchesTerm(g, "microsoft.com")).toBe(false);
		expect(senderMatchesTerm(parseSender("J <joanne@x.com>"), "ann")).toBe(
			false,
		);
	});
});

describe("buildRuleSearchQuery", () => {
	it("narrows a sender rule", () => {
		expect(buildRuleSearchQuery({ static: { from: "google.com" } })).toBe(
			"from:google.com",
		);
	});
	it("combines several senders", () => {
		expect(
			buildRuleSearchQuery({ static: { fromAny: ["a.com", "b@c.com"] } }),
		).toBe("(from:a.com OR from:b@c.com)");
	});
	it("combines sender + subject with AND", () => {
		expect(
			buildRuleSearchQuery({
				static: { from: "google", subject: "Security alert" },
			}),
		).toBe('from:google subject:"Security alert"');
	});
	it("does not narrow OR or AI-only rules", () => {
		expect(
			buildRuleSearchQuery({
				conditionalOperator: "OR",
				static: { from: "google" },
				aiInstructions: "x",
			}),
		).toBeUndefined();
		expect(
			buildRuleSearchQuery({ aiInstructions: "Email is a receipt" }),
		).toBeUndefined();
	});
});
