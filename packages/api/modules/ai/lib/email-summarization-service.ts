import { generateWithSarvam } from "@repo/ai";
import {
	getEmailsForSummary,
	logAiProcessing,
	saveEmailSummary,
} from "@repo/database";
import { logger } from "@repo/logs";
import {
	buildSummaryPrompt,
	clampSummary,
	EmailSummarySchema,
	extractEmailText,
	isFreshSummary,
	SHORT_EMAIL_CHARS,
	SUMMARY_SYSTEM_PROMPT,
} from "./email-summary.prompt";

const CONCURRENCY = 3;

export interface SummaryResult {
	id: string;
	summary: string | null;
	status: "done" | "failed";
}

/**
 * EmailSummarizationService: returns cached summaries and generates missing
 * ones with the existing Sarvam integration. Results are stored on the email
 * row (aiSummary); the original body is never modified. Very short emails are
 * shown as-is rather than paraphrased.
 */
export async function summarizeEmails(
	mailboxId: string,
	ids: string[],
	opts: { force?: boolean } = {},
): Promise<SummaryResult[]> {
	const emails = await getEmailsForSummary(mailboxId, ids);
	const results: SummaryResult[] = [];
	const pending = emails.filter((e) => {
		if (
			!opts.force &&
			e.aiSummaryStatus === "done" &&
			isFreshSummary(e.aiSummary)
		) {
			results.push({ id: e.id, summary: e.aiSummary, status: "done" });
			return false;
		}
		return true;
	});

	for (let i = 0; i < pending.length; i += CONCURRENCY) {
		const chunk = pending.slice(i, i + CONCURRENCY);
		results.push(
			...(await Promise.all(
				chunk.map((e) => summarizeOne(mailboxId, e)),
			)),
		);
	}
	return results;
}

async function summarizeOne(
	mailboxId: string,
	email: {
		id: string;
		from: string;
		subject: string;
		bodyText: string;
		bodyHtml: string;
		snippet: string;
	},
): Promise<SummaryResult> {
	const text = extractEmailText(email);
	try {
		let summary: string;
		if (text.length <= SHORT_EMAIL_CHARS) {
			summary = clampSummary(text || email.subject || "(empty email)");
		} else {
			if (!process.env.SARVAM_API_KEY) {
				throw new Error("AI summaries are not configured");
			}
			const result = await generateWithSarvam({
				schema: EmailSummarySchema,
				temperature: 0.2,
				system: SUMMARY_SYSTEM_PROMPT,
				prompt: buildSummaryPrompt({
					from: email.from,
					subject: email.subject,
					text,
				}),
			});
			summary = clampSummary(result.summary);
		}
		await saveEmailSummary(mailboxId, email.id, {
			summary,
			status: "done",
		});
		await logAiProcessing({
			mailboxId,
			emailId: email.id,
			type: "summary",
			status: "success",
		});
		return { id: email.id, summary, status: "done" };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		logger.error("[email-summary] failed", {
			emailId: email.id,
			error: message,
		});
		await saveEmailSummary(mailboxId, email.id, {
			summary: null,
			status: "failed",
			error: message.slice(0, 500),
		});
		await logAiProcessing({
			mailboxId,
			emailId: email.id,
			type: "summary",
			status: "error",
			error: message,
		});
		return { id: email.id, summary: null, status: "failed" };
	}
}
