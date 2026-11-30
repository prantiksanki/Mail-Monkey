import {
	rewriteDeniedToolResults,
	withDeniedToolResultsSupport,
} from "@repo/ai/lib/denied-tool-results";
import { describe, expect, it } from "vitest";

describe("rewriteDeniedToolResults", () => {
	it("turns an execution-denied result into text and drops approval parts", () => {
		const prompt = [
			{ role: "user", content: [{ type: "text", text: "send it" }] },
			{
				role: "tool",
				content: [
					{
						type: "tool-approval-response",
						approvalId: "a1",
						approved: false,
					},
					{
						type: "tool-result",
						toolCallId: "c1",
						toolName: "sendEmail",
						output: {
							type: "execution-denied",
							reason: "User declined",
						},
					},
					{
						type: "tool-result",
						toolCallId: "c2",
						toolName: "searchEmails",
						output: { type: "json", value: { ok: true } },
					},
				],
			},
		];
		const out = rewriteDeniedToolResults(prompt);
		expect(out[0]).toBe(prompt[0]);
		expect(out[1].content).toEqual([
			{
				type: "tool-result",
				toolCallId: "c1",
				toolName: "sendEmail",
				output: {
					type: "text",
					value: "The user declined this action (User declined). It was not performed.",
				},
			},
			{
				type: "tool-result",
				toolCallId: "c2",
				toolName: "searchEmails",
				output: { type: "json", value: { ok: true } },
			},
		]);
	});

	it("rewrites prompts passed to the wrapped model only", async () => {
		const seen: unknown[] = [];
		const model = withDeniedToolResultsSupport({
			modelId: "m",
			doStream: async (opts: { prompt: unknown[] }) => {
				seen.push(opts.prompt);
				return "stream";
			},
		});
		expect(model.modelId).toBe("m");
		await expect(
			model.doStream({
				prompt: [
					{
						role: "tool",
						content: [
							{
								type: "tool-result",
								toolCallId: "c",
								toolName: "t",
								output: { type: "execution-denied" },
							},
						],
					},
				],
			}),
		).resolves.toBe("stream");
		expect(JSON.stringify(seen[0])).toContain(
			"The user declined this action. It was not performed.",
		);
	});
});
