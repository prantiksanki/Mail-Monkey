import { describe, expect, it } from "vitest";
import {
	conversationFilterWhere,
	parseConversationFilter,
} from "./conversation-filters";

describe("parseConversationFilter", () => {
	it("parses built-in views and defaults to all", () => {
		expect(parseConversationFilter(undefined)).toEqual({ type: "all" });
		expect(parseConversationFilter("inbox")).toEqual({ type: "inbox" });
		expect(parseConversationFilter("important")).toEqual({
			type: "important",
		});
		expect(parseConversationFilter("bogus")).toEqual({ type: "all" });
	});

	it("parses AI categories case-insensitively and rejects unknown ones", () => {
		expect(parseConversationFilter("category:promotion")).toEqual({
			type: "category",
			category: "PROMOTION",
		});
		expect(parseConversationFilter("category:SPAMMY")).toEqual({
			type: "all",
		});
	});

	it("keeps rule label names as written", () => {
		expect(parseConversationFilter("label:LinkedIn Jobs")).toEqual({
			type: "label",
			label: "LinkedIn Jobs",
		});
		expect(parseConversationFilter("label:  ")).toEqual({ type: "all" });
	});
});

describe("conversationFilterWhere", () => {
	it("builds the email condition for each tab", () => {
		expect(conversationFilterWhere({ type: "all" })).toBeUndefined();
		expect(conversationFilterWhere({ type: "inbox" })).toEqual({
			labelIds: { has: "INBOX" },
		});
		expect(
			conversationFilterWhere({ type: "inbox" }, [], "me@x.com"),
		).toEqual({
			OR: [
				{ labelIds: { has: "INBOX" } },
				{
					fromEmail: { equals: "me@x.com", mode: "insensitive" },
					to: { contains: "me@x.com", mode: "insensitive" },
				},
			],
		});
		expect(conversationFilterWhere({ type: "unread" })).toEqual({
			isUnread: true,
			isOutgoing: false,
		});
		expect(
			conversationFilterWhere({ type: "category", category: "SOCIAL" }),
		).toEqual({ category: "SOCIAL" });
	});

	it("matches a label by its name and provider id", () => {
		expect(
			conversationFilterWhere({ type: "label", label: "LinkedIn" }, [
				"LinkedIn",
				"Label_12",
			]),
		).toEqual({ labelIds: { hasSome: ["LinkedIn", "Label_12"] } });
		expect(
			conversationFilterWhere({ type: "label", label: "LinkedIn" }),
		).toEqual({ labelIds: { hasSome: ["LinkedIn"] } });
	});
});
