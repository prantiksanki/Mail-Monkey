import { describe, expect, it } from "vitest";
import { RULE_TEMPLATES } from "../rule-templates";
import type { ParsedEmail } from "./email-parser";
import { evaluateRule } from "./rule-evaluator";
import {
	buildLibraryRuleInput,
	findLibraryRule,
	findTemplate,
	IMPORTANT_MAIL_EXCLUSION,
	libraryView,
	normalizeSenders,
	orderRulesForExecution,
	providerSupport,
	senderMatches,
	withPreservedSenders,
} from "./rule-library";

const template = (id: string) => {
	const t = findTemplate(id);
	if (!t) {
		throw new Error(`missing template ${id}`);
	}
	return t;
};

function email(fromEmail: string): ParsedEmail {
	return {
		id: "m1",
		threadId: "t1",
		from: `Someone <${fromEmail}>`,
		fromEmail,
		to: "me@example.com",
		toEmail: "me@example.com",
		subject: "Hello",
		snippet: "",
		bodyText: "",
		bodyHtml: "",
		labelIds: ["INBOX"],
		date: new Date(),
	} as unknown as ParsedEmail;
}

describe("Customized Rules library", () => {
	it("has all 31 rules across the 8 categories, with descriptions", () => {
		expect(RULE_TEMPLATES).toHaveLength(31);
		expect(new Set(RULE_TEMPLATES.map((t) => t.category)).size).toBe(8);
		for (const t of RULE_TEMPLATES) {
			expect(t.description.length).toBeGreaterThan(20);
			// Library rules never send, reply or forward mail.
			for (const a of t.rule.actions) {
				expect(["LABEL", "ARCHIVE", "MARK_READ"]).toContain(a.type);
			}
		}
	});

	it("only VIP and client rules need a sender list", () => {
		expect(
			RULE_TEMPLATES.filter((t) => t.needsSenders).map((t) => t.id),
		).toEqual(["vip-flag", "key-clients"]);
	});

	it("protects important mail from archive and mark-read rules", () => {
		for (const t of RULE_TEMPLATES) {
			const built = buildLibraryRuleInput(t, ["@x.com"]);
			const hides = t.rule.actions.some(
				(a) => a.type === "ARCHIVE" || a.type === "MARK_READ",
			);
			const text = built.condition.aiInstructions ?? "";
			if (hides && t.category !== "Security") {
				expect(text).toContain(IMPORTANT_MAIL_EXCLUSION);
			} else {
				expect(text).not.toContain(IMPORTANT_MAIL_EXCLUSION);
			}
		}
	});

	it("builds sender-list rules without AI guessing", () => {
		const built = buildLibraryRuleInput(template("vip-flag"), [
			"ceo@acme.com",
		]);
		expect(built.condition).toEqual({
			static: { fromAny: ["ceo@acme.com"] },
		});
		expect(built.actions).toEqual([
			{ type: "LABEL", fields: { label: "VIP" } },
		]);
	});

	it("normalizes and validates senders", () => {
		expect(
			normalizeSenders([
				" CEO@Acme.com ",
				"acme.com",
				"@Client.io",
				"mailto:a@b.co",
				"ceo@acme.com",
				"not an email",
				"",
			]),
		).toEqual({
			senders: ["ceo@acme.com", "@acme.com", "@client.io", "a@b.co"],
			invalid: ["not an email"],
		});
	});

	it("matches exact addresses and domains (including subdomains)", () => {
		const list = ["ceo@acme.com", "@client.io"];
		expect(senderMatches("CEO@acme.com", list)).toBe(true);
		expect(senderMatches("cfo@acme.com", list)).toBe(false);
		expect(senderMatches("anna@client.io", list)).toBe(true);
		expect(senderMatches("bot@mail.client.io", list)).toBe(true);
		expect(senderMatches("x@notclient.io", list)).toBe(false);
		expect(senderMatches("x@client.io.evil.com", list)).toBe(false);
		expect(senderMatches("", list)).toBe(false);
	});

	it("evaluates sender lists without matching everything", async () => {
		const condition = { static: { fromAny: ["@client.io"] } };
		expect(await evaluateRule(email("anna@client.io"), condition)).toBe(
			true,
		);
		expect(await evaluateRule(email("x@other.com"), condition)).toBe(false);
		// An empty list must match nothing, not fall back to "no conditions".
		expect(
			await evaluateRule(email("x@other.com"), {
				static: { fromAny: [] },
			}),
		).toBe(false);
	});

	it("links rules by name and reports state", () => {
		const rules = [
			{
				id: "r1",
				name: "archive newsletters",
				enabled: false,
				condition: {},
			},
		];
		const t = template("newsletters");
		const view = libraryView(t, findLibraryRule(rules, t), "GOOGLE");
		expect(view).toMatchObject({
			enabled: false,
			ruleId: "r1",
			labels: ["Newsletter"],
		});
		expect(view.whenEnabled).toContain("archives it");
		const unused = libraryView(template("orders"), undefined, "OUTLOOK");
		expect(unused).toMatchObject({ enabled: false, ruleId: null });
		expect(unused.actions[0]).toContain("category");
	});

	it("keeps a sender list when another editor saves the rule", () => {
		const prev = { static: { fromAny: ["@acme.com"] } };
		expect(
			withPreservedSenders(prev, { static: { subject: "x" } }),
		).toEqual({ static: { subject: "x", fromAny: ["@acme.com"] } });
		// Explicitly changed lists win.
		expect(
			withPreservedSenders(prev, { static: { fromAny: ["a@b.co"] } }),
		).toEqual({ static: { fromAny: ["a@b.co"] } });
		expect(withPreservedSenders({}, { aiInstructions: "x" })).toEqual({
			aiInstructions: "x",
		});
	});

	it("runs archive rules after label rules", () => {
		const ordered = orderRulesForExecution([
			{ id: "a", actions: [{ type: "ARCHIVE" }] },
			{ id: "b", actions: [{ type: "LABEL" }] },
			{ id: "c", actions: [{ type: "MARK_READ" }] },
		]);
		expect(ordered.map((r) => r.id)).toEqual(["b", "c", "a"]);
	});

	it("is honest about IMAP", () => {
		expect(providerSupport("GOOGLE").automatic).toBe(true);
		expect(providerSupport("OUTLOOK").automatic).toBe(true);
		expect(providerSupport("IMAP").automatic).toBe(false);
	});
});
