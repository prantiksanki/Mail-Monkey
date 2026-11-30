import { ORPCError } from "@orpc/server";
import { generateWithSarvam } from "@repo/ai";
import { getEmailById, logAiProcessing } from "@repo/database";
import { logger } from "@repo/logs";
import { extractEmailText } from "./email-summary.prompt";
import {
	buildSmartReplyPrompt,
	SMART_REPLY_STYLE_LABELS,
	SMART_REPLY_STYLES,
	SMART_REPLY_SYSTEM_PROMPT,
	SmartRepliesSchema,
} from "./smart-reply.prompt";

export interface SmartReplyOption {
	style: (typeof SMART_REPLY_STYLES)[number];
	label: string;
	body: string;
}

/**
 * SmartReplyService: turns a short instruction ("tell them I'm available
 * tomorrow") into 3–4 complete replies to a stored email. Nothing is sent
 * here — sending is a separate, explicitly confirmed action.
 */
export async function generateSmartReplies(input: {
	mailboxId: string;
	messageId: string;
	instruction: string;
	userName?: string | null;
}): Promise<SmartReplyOption[]> {
	const email = await getEmailById(input.mailboxId, input.messageId);
	if (!email) {
		throw new ORPCError("NOT_FOUND", { message: "Email not found" });
	}
	if (!process.env.SARVAM_API_KEY) {
		throw new ORPCError("INTERNAL_SERVER_ERROR", {
			message: "AI replies are not available",
		});
	}
	try {
		const result = await generateWithSarvam({
			schema: SmartRepliesSchema,
			temperature: 0.7,
			system: SMART_REPLY_SYSTEM_PROMPT,
			prompt: buildSmartReplyPrompt({
				from: email.from,
				subject: email.subject,
				text: extractEmailText(email),
				instruction: input.instruction,
				userName: input.userName,
			}),
		});
		await logAiProcessing({
			mailboxId: input.mailboxId,
			emailId: email.id,
			type: "smart_reply",
			status: "success",
		});
		// Stable style order; drop duplicates the model may repeat.
		const seen = new Set<string>();
		return SMART_REPLY_STYLES.flatMap((style) => {
			const option = result.options.find((o) => o.style === style);
			if (!option || seen.has(style) || !option.body.trim()) {
				return [];
			}
			seen.add(style);
			return [
				{
					style,
					label: SMART_REPLY_STYLE_LABELS[style],
					body: option.body.trim(),
				},
			];
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		logger.error("[smart-reply] failed", {
			messageId: input.messageId,
			error: message,
		});
		await logAiProcessing({
			mailboxId: input.mailboxId,
			emailId: email.id,
			type: "smart_reply",
			status: "error",
			error: message,
		});
		throw new ORPCError("INTERNAL_SERVER_ERROR", {
			message: "Could not generate replies. Please try again.",
		});
	}
}
