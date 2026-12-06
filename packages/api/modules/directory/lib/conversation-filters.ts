/**
 * Chat-list category tabs. A filter key is one of:
 *   "all" | "inbox" | "unread" | "important"
 *   "category:<PRIMARY|NEWSLETTER|PROMOTION|SOCIAL>"  (AI classification)
 *   "label:<name>"                                     (rule-created label)
 * Pure (no DB/provider imports) so it can be unit-tested.
 */

export const AI_CATEGORIES = {
	PRIMARY: "Primary",
	NEWSLETTER: "Newsletters",
	PROMOTION: "Promotions",
	SOCIAL: "Social",
} as const;

export type AiCategory = keyof typeof AI_CATEGORIES;

export type ConversationFilter =
	| { type: "all" }
	| { type: "inbox" }
	| { type: "unread" }
	| { type: "important" }
	| { type: "category"; category: AiCategory }
	| { type: "label"; label: string };

export function parseConversationFilter(
	raw: string | undefined,
): ConversationFilter {
	const value = (raw ?? "all").trim();
	if (value === "inbox" || value === "unread" || value === "important") {
		return { type: value };
	}
	if (value.startsWith("category:")) {
		const category = value.slice("category:".length).toUpperCase();
		if (category in AI_CATEGORIES) {
			return { type: "category", category: category as AiCategory };
		}
	}
	if (value.startsWith("label:")) {
		const label = value.slice("label:".length).trim();
		if (label) {
			return { type: "label", label };
		}
	}
	return { type: "all" };
}

/**
 * The extra email condition for a filter. Labels match by name and by the
 * provider's label id (Gmail rows may hold "Label_12" instead of the name).
 */
export function conversationFilterWhere(
	filter: ConversationFilter,
	labelMatchValues: string[] = [],
	selfEmail?: string,
) {
	switch (filter.type) {
		case "inbox":
			if (!selfEmail) {
				return { labelIds: { has: "INBOX" } };
			}
			// Mail in the provider's Inbox, plus mail the user sent to their own
			// address (whose copy can be stored without the INBOX label).
			return {
				OR: [
					{ labelIds: { has: "INBOX" } },
					...(selfEmail
						? [
								{
									fromEmail: {
										equals: selfEmail,
										mode: "insensitive" as const,
									},
									to: {
										contains: selfEmail,
										mode: "insensitive" as const,
									},
								},
							]
						: []),
				],
			};
		case "unread":
			return { isUnread: true, isOutgoing: false };
		case "important":
			return { labelIds: { has: "IMPORTANT" } };
		case "category":
			return { category: filter.category };
		case "label":
			return {
				labelIds: {
					hasSome:
						labelMatchValues.length > 0
							? labelMatchValues
							: [filter.label],
				},
			};
		default:
			return undefined;
	}
}
