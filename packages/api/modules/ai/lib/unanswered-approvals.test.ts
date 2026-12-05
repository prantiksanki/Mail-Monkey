import { convertToModelMessages, type UIMessage } from "@repo/ai";
import { describe, expect, it } from "vitest";
import {
	closeUnansweredApprovals,
	NOT_CONFIRMED_REASON,
} from "./unanswered-approvals";

const send = (state: string, approval: Record<string, unknown> = {}) => ({
	type: "tool-sendEmail",
	toolCallId: "c1",
	state,
	input: { to: "a@b.co", subject: "hi", body: "hello" },
	approval: { id: "ap1", ...approval },
});

const history = (part: object) => [
	{
		id: "u1",
		role: "user",
		parts: [{ type: "text", text: "mail a@b.co hi" }],
	},
	{ id: "a1", role: "assistant", parts: [{ type: "step-start" }, part] },
	{
		id: "u2",
		role: "user",
		parts: [{ type: "text", text: "send the mail" }],
	},
];

/** Tool calls that have no matching result — what providers reject. */
async function unresolvedCalls(messages: unknown[]) {
	const model = await convertToModelMessages(messages as UIMessage[]);
	const calls = new Set<string>();
	const results = new Set<string>();
	for (const m of model) {
		for (const c of Array.isArray(m.content) ? m.content : []) {
			if (c.type === "tool-call") {
				calls.add(c.toolCallId);
			}
			if (c.type === "tool-result") {
				results.add(c.toolCallId);
			}
		}
	}
	return [...calls].filter((id) => !results.has(id));
}

describe("closeUnansweredApprovals", () => {
	it("reproduces the bug: a pending approval leaves a call without a result", async () => {
		expect(
			await unresolvedCalls(history(send("approval-requested"))),
		).toEqual(["c1"]);
	});

	it.each([
		["approval-requested", {}],
		["approval-responded", { approved: false, reason: "User declined" }],
		["approval-responded", { approved: true }],
	])("closes a %s tool in an earlier message", async (state, approval) => {
		const fixed = closeUnansweredApprovals(history(send(state, approval)));
		expect(fixed[1].parts[1]).toMatchObject({
			state: "output-denied",
			approval: {
				id: "ap1",
				approved: false,
				reason: NOT_CONFIRMED_REASON,
			},
		});
		expect(await unresolvedCalls(fixed)).toEqual([]);
	});

	it("leaves the newest message alone so approvals still run", () => {
		const messages = history(
			send("approval-responded", { approved: true }),
		);
		const resubmit = messages.slice(0, 2);
		expect(closeUnansweredApprovals(resubmit)).toEqual(resubmit);
	});

	it("leaves finished tools and other messages untouched", () => {
		const done = {
			type: "tool-sendEmail",
			toolCallId: "c1",
			state: "output-available",
			input: {},
			output: { sent: true },
		};
		const messages = history(done);
		const fixed = closeUnansweredApprovals(messages);
		expect(fixed[1]).toBe(messages[1]);
		expect(fixed[0]).toBe(messages[0]);
	});
});
