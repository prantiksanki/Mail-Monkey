/**
 * When the user cancels a tool that needed approval, the AI SDK (v6) adds a
 * tool result with `output.type: "execution-denied"`. The pinned
 * @ai-sdk/openai-compatible 1.0.20 adapter predates that type and sends the
 * tool message with no `content`, which Sarvam rejects ("tool.content: Field
 * required") — so every cancelled confirmation ended in an error. These
 * helpers turn denials into plain-text tool results the adapter understands
 * and drop approval-response parts it can't serialize.
 */

interface PromptPart {
	type: string;
	output?: { type: string; reason?: string; value?: unknown };
	[key: string]: unknown;
}

interface PromptMessage {
	role: string;
	content: unknown;
	[key: string]: unknown;
}

export function rewriteDeniedToolResults<T extends PromptMessage>(
	prompt: T[],
): T[] {
	return prompt.map((message) => {
		if (message.role !== "tool" || !Array.isArray(message.content)) {
			return message;
		}
		const content = (message.content as PromptPart[])
			.filter((part) => part.type === "tool-result")
			.map((part) => {
				if (part.output?.type !== "execution-denied") {
					return part;
				}
				const reason = part.output.reason?.trim();
				return {
					...part,
					output: {
						type: "text",
						value: `The user declined this action${reason ? ` (${reason})` : ""}. It was not performed.`,
					},
				};
			});
		return { ...message, content };
	});
}

type CallOptions = { prompt: PromptMessage[] } & Record<string, unknown>;

/**
 * Wraps a language model so every request's prompt goes through
 * rewriteDeniedToolResults. Everything else passes straight through.
 */
export function withDeniedToolResultsSupport<M extends object>(model: M): M {
	return new Proxy(model, {
		get(target, prop, receiver) {
			const value = Reflect.get(target, prop, receiver);
			if (
				(prop === "doGenerate" || prop === "doStream") &&
				typeof value === "function"
			) {
				return (options: CallOptions) =>
					value.call(target, {
						...options,
						prompt: rewriteDeniedToolResults(options.prompt),
					});
			}
			return value;
		},
	});
}
