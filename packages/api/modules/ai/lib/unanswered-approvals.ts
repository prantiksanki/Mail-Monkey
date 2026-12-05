/**
 * Closes tool approvals the user never answered before moving on.
 *
 * When a risky tool (sendEmail, deleteEmail…) waits for approval and the
 * user sends a new message instead of tapping Approve/Cancel, the history
 * holds a tool call with no result. Model providers reject that ("tool call
 * without a response"), so the whole reply failed with "An error occurred."
 * Here every such tool in an earlier message is marked denied: the model
 * sees "not confirmed — nothing was done" and can ask again. The newest
 * message is left alone, since that's where a just-answered approval is
 * resubmitted to run.
 */

export const NOT_CONFIRMED_REASON =
	"The user didn't confirm this action and sent a new message instead, so it was not done.";

const UNANSWERED = new Set(["approval-requested", "approval-responded"]);

interface UiPart {
	type?: unknown;
	state?: unknown;
	approval?: { id?: unknown } | null;
	[key: string]: unknown;
}

interface UiMessage {
	role?: unknown;
	parts?: unknown;
	[key: string]: unknown;
}

export function closeUnansweredApprovals<T>(messages: T[]): T[] {
	return (messages as UiMessage[]).map((message, index) => {
		if (
			index === messages.length - 1 ||
			message.role !== "assistant" ||
			!Array.isArray(message.parts)
		) {
			return message;
		}
		let changed = false;
		const parts = (message.parts as UiPart[]).map((part) => {
			if (
				typeof part?.type !== "string" ||
				!(
					part.type.startsWith("tool-") ||
					part.type === "dynamic-tool"
				) ||
				!UNANSWERED.has(String(part.state))
			) {
				return part;
			}
			changed = true;
			return {
				...part,
				state: "output-denied",
				approval: {
					id: String(part.approval?.id ?? ""),
					approved: false,
					reason: NOT_CONFIRMED_REASON,
				},
			};
		});
		return changed ? { ...message, parts } : message;
	}) as T[];
}
