import { ORPCError } from "@orpc/server";
import { logger } from "@repo/logs";
import { integrationApiCalls } from "@repo/metrics";
import { type gmail_v1, google } from "googleapis";
import { getOAuth2Client } from "./google-auth";

type Gmail = gmail_v1.Gmail;

async function getGmail(accountId: string): Promise<Gmail> {
	const auth = await getOAuth2Client(accountId);
	return google.gmail({ version: "v1", auth });
}

/** Google errors carry the HTTP status either on `.response.status` or `.status` depending on where they were thrown from. */
function getErrorStatus(error: unknown): number | undefined {
	return (
		(error as { response?: { status?: number } }).response?.status ??
		(error as { status?: number }).status
	);
}

const RATE_LIMIT_REASONS = new Set([
	"rateLimitExceeded",
	"userRateLimitExceeded",
	"quotaExceeded",
]);

/**
 * Gmail signals quota exhaustion with 429, or with a 403 whose reason is
 * rateLimitExceeded/userRateLimitExceeded/quotaExceeded. Those are temporary
 * and must not be mistaken for a revoked grant.
 */
function isRateLimitError(
	error: unknown,
	status: number | undefined,
	message: string,
): boolean {
	if (status === 429) {
		return true;
	}
	if (status !== 403) {
		return false;
	}
	const details = error as {
		errors?: { reason?: string }[];
		response?: { data?: { error?: { errors?: { reason?: string }[] } } };
	};
	const reasons = [
		...(details.errors ?? []),
		...(details.response?.data?.error?.errors ?? []),
	].map((e) => e.reason);
	return (
		reasons.some((reason) => reason && RATE_LIMIT_REASONS.has(reason)) ||
		/quota exceeded|rate limit/i.test(message)
	);
}

export function translateGmailError(error: unknown, accountId: string): Error {
	if (error instanceof ORPCError) {
		return error;
	}

	const message = error instanceof Error ? error.message : String(error);
	const status = getErrorStatus(error);

	if (isRateLimitError(error, status, message)) {
		logger.warn("[gmail-client] Gmail rate limit hit", {
			accountId,
			status,
			message,
		});
		return new ORPCError("TOO_MANY_REQUESTS", {
			message:
				"Gmail is temporarily limiting requests for this mailbox — please try again in a minute.",
		});
	}

	if (
		message.includes("invalid_grant") ||
		message.includes("invalid_token")
	) {
		logger.warn("[gmail-client] Refresh token rejected by Google", {
			accountId,
		});
		return new ORPCError("UNAUTHORIZED", {
			message:
				"Gmail connection expired — please reconnect your mailbox.",
		});
	}

	if (status === 401 || status === 403) {
		logger.warn("[gmail-client] Gmail authorization rejected", {
			accountId,
			status,
			message,
		});
		return new ORPCError("UNAUTHORIZED", {
			message:
				"Gmail authorization is no longer valid — please reconnect your mailbox.",
		});
	}

	// 400 INVALID_ARGUMENT and other client errors are almost always a
	// misconfiguration (e.g. a Pub/Sub topic in the wrong GCP project).
	// Surface Google's own message instead of an opaque 500 so the cause
	// is visible to the caller.
	if (status === 400) {
		const googleMessage =
			(
				error as {
					response?: { data?: { error?: { message?: string } } };
				}
			).response?.data?.error?.message ?? message;
		logger.error("[gmail-client] Gmail API rejected request", {
			accountId,
			status,
			message: googleMessage,
		});
		return new ORPCError("BAD_REQUEST", {
			message: `Gmail rejected the request: ${googleMessage}`,
		});
	}

	logger.error("[gmail-client] Gmail API error", {
		accountId,
		status,
		message,
	});
	return error instanceof Error ? error : new Error(message);
}

// Gmail doesn't send classic X-RateLimit-* headers on the googleapis SDK
// response — it enforces quota out-of-band and just returns 403/429 once
// exhausted. So unlike Outlook, there's no real "remaining" number to gauge;
// `integrationApiCalls`'s status_code label (403/429 counts) is the proxy for
// rate-limit proximity here.
async function callGmail<T>(
	accountId: string,
	endpoint: string,
	fn: (gmail: Gmail) => Promise<T>,
): Promise<T> {
	const gmail = await getGmail(accountId);
	try {
		const result = await fn(gmail);
		integrationApiCalls.inc({
			provider: "gmail",
			endpoint,
			status_code: "200",
		});
		return result;
	} catch (error) {
		const status = getErrorStatus(error);
		integrationApiCalls.inc({
			provider: "gmail",
			endpoint,
			status_code: status ? String(status) : "error",
		});
		throw translateGmailError(error, accountId);
	}
}

// --- Message Operations ---

export async function listMessages(
	accountId: string,
	opts: {
		maxResults?: number;
		pageToken?: string;
		q?: string;
		labelIds?: string[];
	} = {},
) {
	return callGmail(accountId, "messages.list", async (gmail) => {
		const res = await gmail.users.messages.list({
			userId: "me",
			maxResults: opts.maxResults,
			pageToken: opts.pageToken,
			q: opts.q,
			labelIds: opts.labelIds,
		});
		return res.data;
	});
}

export async function getMessage(
	accountId: string,
	messageId: string,
	format: "minimal" | "full" | "metadata" = "full",
) {
	return callGmail(accountId, "messages.get", async (gmail) => {
		const res = await gmail.users.messages.get({
			userId: "me",
			id: messageId,
			format,
		});
		// Gmail leaves out the data of very large body parts and gives only an
		// attachmentId; fetch those so the full email body is parsed.
		if (format === "full" && res.data.payload) {
			const large: {
				body: { data?: string | null; attachmentId?: string | null };
			}[] = [];
			const walk = (part: typeof res.data.payload) => {
				if (!part) {
					return;
				}
				if (
					part.mimeType?.startsWith("text/") &&
					!part.filename &&
					part.body?.attachmentId &&
					!part.body.data
				) {
					large.push(part as (typeof large)[number]);
				}
				for (const child of part.parts ?? []) {
					walk(child);
				}
			};
			walk(res.data.payload);
			for (const part of large) {
				const attachment = await gmail.users.messages.attachments.get({
					userId: "me",
					messageId,
					id: part.body.attachmentId as string,
				});
				part.body.data = attachment.data.data ?? null;
			}
		}
		return res.data;
	});
}

/** The message's part tree without any content — enough to list its files. */
const PART_FIELDS =
	"mimeType,filename,headers(name,value),body(size,attachmentId)";
const PARTS_DEEP = `${PART_FIELDS},parts(${PART_FIELDS},parts(${PART_FIELDS},parts(${PART_FIELDS},parts(${PART_FIELDS}))))`;

export async function getMessageStructure(
	accountId: string,
	messageId: string,
) {
	return callGmail(accountId, "messages.get", async (gmail) => {
		const res = await gmail.users.messages.get({
			userId: "me",
			id: messageId,
			format: "full",
			fields: `id,threadId,snippet,internalDate,labelIds,payload(${PARTS_DEEP})`,
		});
		return res.data;
	});
}

/** Fetches one attachment's raw bytes by its Gmail attachmentId. */
export async function getAttachment(
	accountId: string,
	messageId: string,
	attachmentId: string,
) {
	return callGmail(accountId, "messages.attachments.get", async (gmail) => {
		const res = await gmail.users.messages.attachments.get({
			userId: "me",
			messageId,
			id: attachmentId,
		});
		return res.data;
	});
}

export async function modifyMessageLabels(
	accountId: string,
	messageId: string,
	addLabelIds: string[] = [],
	removeLabelIds: string[] = [],
) {
	return callGmail(accountId, "messages.modify", async (gmail) => {
		const res = await gmail.users.messages.modify({
			userId: "me",
			id: messageId,
			requestBody: { addLabelIds, removeLabelIds },
		});
		return res.data;
	});
}

// --- Label Operations ---

export async function listLabels(accountId: string) {
	return callGmail(accountId, "labels.list", async (gmail) => {
		const res = await gmail.users.labels.list({ userId: "me" });
		return res.data.labels ?? [];
	});
}

export interface GmailLabelColor {
	backgroundColor: string;
	textColor: string;
}

export async function createLabel(
	accountId: string,
	name: string,
	color?: GmailLabelColor,
) {
	return callGmail(accountId, "labels.create", async (gmail) => {
		const res = await gmail.users.labels.create({
			userId: "me",
			requestBody: {
				name,
				labelListVisibility: "labelShow",
				messageListVisibility: "show",
				// Gmail only accepts colors from its fixed allowed palette.
				...(color ? { color } : {}),
			},
		});
		return res.data;
	});
}

/** Updates an existing label's colour (used to keep Gmail in sync with ZeroMail). */
export async function updateLabelColor(
	accountId: string,
	labelId: string,
	color: GmailLabelColor,
) {
	return callGmail(accountId, "labels.patch", async (gmail) => {
		const res = await gmail.users.labels.patch({
			userId: "me",
			id: labelId,
			requestBody: { color },
		});
		return res.data;
	});
}

/**
 * Deletes a Gmail user label. Gmail automatically removes it from every message
 * it was applied to. Deleting is not idempotent — a missing label yields a 404,
 * which callers treat as already-gone.
 */
export async function deleteLabel(accountId: string, labelId: string) {
	return callGmail(accountId, "labels.delete", async (gmail) => {
		await gmail.users.labels.delete({ userId: "me", id: labelId });
	});
}

// --- Watch / History Operations ---

export async function startWatch(accountId: string, topicName: string) {
	return callGmail(accountId, "watch", async (gmail) => {
		const res = await gmail.users.watch({
			userId: "me",
			requestBody: { topicName },
		});
		logger.info("[gmail-client] Watch registration response", {
			accountId,
			topicName,
			historyId: res.data.historyId,
			expiration: res.data.expiration,
		});
		return res.data;
	});
}

export async function stopWatch(accountId: string) {
	await callGmail(accountId, "stop", async (gmail) => {
		await gmail.users.stop({ userId: "me" });
	});
}

export async function listHistory(
	accountId: string,
	startHistoryId: string,
	opts: {
		maxResults?: number;
		historyTypes?: string[];
		labelId?: string;
		pageToken?: string;
	} = {},
) {
	return callGmail(accountId, "history.list", async (gmail) => {
		const res = await gmail.users.history.list({
			userId: "me",
			startHistoryId,
			maxResults: opts.maxResults,
			historyTypes: opts.historyTypes,
			labelId: opts.labelId,
			pageToken: opts.pageToken,
		});
		return res.data;
	});
}

/** The mailbox's current history id — the starting point for history sync. */
export async function getCurrentHistoryId(accountId: string) {
	return callGmail(accountId, "getProfile", async (gmail) => {
		const res = await gmail.users.getProfile({ userId: "me" });
		return res.data.historyId ?? null;
	});
}

export async function trashMessage(accountId: string, messageId: string) {
	return callGmail(accountId, "messages.trash", async (gmail) => {
		const res = await gmail.users.messages.trash({
			userId: "me",
			id: messageId,
		});
		return res.data;
	});
}

/**
 * Ensures a message is in Gmail's Trash. Used by our "delete" action: Gmail's
 * true permanent-delete API (messages.delete) needs the broad
 * `https://mail.google.com/` scope, which we don't request — so we keep the
 * message in Trash (Gmail auto-purges after 30 days) and remove our local copy
 * so it disappears from the app immediately. Trashing is idempotent.
 */
export async function deleteMessage(accountId: string, messageId: string) {
	return callGmail(accountId, "messages.trash", async (gmail) => {
		await gmail.users.messages.trash({
			userId: "me",
			id: messageId,
		});
	});
}

// --- Send / Draft Operations ---

export async function sendMessage(
	accountId: string,
	raw: string,
	// Gmail only files a reply into the original conversation when the
	// thread id is passed alongside matching In-Reply-To/References headers.
	threadId?: string,
) {
	return callGmail(accountId, "messages.send", async (gmail) => {
		const res = await gmail.users.messages.send({
			userId: "me",
			requestBody: { raw, ...(threadId ? { threadId } : {}) },
		});
		return res.data;
	});
}

/** Above this size the message goes through Gmail's media upload endpoint. */
const RAW_SEND_LIMIT_BYTES = 4 * 1024 * 1024;

/**
 * Sends a complete MIME message (see mime-builder.ts). Small messages use the
 * `raw` field; larger ones (attachments) use the upload endpoint, which
 * accepts messages up to Gmail's 35 MB API limit.
 */
export async function sendMimeMessage(
	accountId: string,
	mime: string,
	threadId?: string,
) {
	const size = Buffer.byteLength(mime, "utf-8");
	return callGmail(accountId, "messages.send", async (gmail) => {
		if (size <= RAW_SEND_LIMIT_BYTES) {
			const raw = Buffer.from(mime, "utf-8")
				.toString("base64")
				.replace(/\+/g, "-")
				.replace(/\//g, "_")
				.replace(/=+$/, "");
			const res = await gmail.users.messages.send({
				userId: "me",
				requestBody: { raw, ...(threadId ? { threadId } : {}) },
			});
			return res.data;
		}
		const res = await gmail.users.messages.send({
			userId: "me",
			requestBody: threadId ? { threadId } : {},
			media: { mimeType: "message/rfc822", body: mime },
		});
		return res.data;
	});
}

export async function createDraft(
	accountId: string,
	raw: string,
	threadId?: string,
) {
	return callGmail(accountId, "drafts.create", async (gmail) => {
		const res = await gmail.users.drafts.create({
			userId: "me",
			requestBody: {
				message: { raw, ...(threadId ? { threadId } : {}) },
			},
		});
		return res.data;
	});
}

export async function updateDraft(
	accountId: string,
	draftId: string,
	raw: string,
	threadId?: string,
) {
	return callGmail(accountId, "drafts.update", async (gmail) => {
		const res = await gmail.users.drafts.update({
			userId: "me",
			id: draftId,
			requestBody: {
				message: { raw, ...(threadId ? { threadId } : {}) },
			},
		});
		return res.data;
	});
}

export async function sendDraft(accountId: string, draftId: string) {
	return callGmail(accountId, "drafts.send", async (gmail) => {
		const res = await gmail.users.drafts.send({
			userId: "me",
			requestBody: { id: draftId },
		});
		return res.data;
	});
}

export async function deleteDraft(accountId: string, draftId: string) {
	return callGmail(accountId, "drafts.delete", async (gmail) => {
		await gmail.users.drafts.delete({ userId: "me", id: draftId });
	});
}

export async function listDrafts(
	accountId: string,
	opts: { maxResults?: number; pageToken?: string } = {},
) {
	return callGmail(accountId, "drafts.list", async (gmail) => {
		const res = await gmail.users.drafts.list({
			userId: "me",
			maxResults: opts.maxResults,
			pageToken: opts.pageToken,
		});
		return res.data;
	});
}

export async function getDraft(
	accountId: string,
	draftId: string,
	format: "minimal" | "full" | "metadata" | "raw" = "full",
) {
	return callGmail(accountId, "drafts.get", async (gmail) => {
		const res = await gmail.users.drafts.get({
			userId: "me",
			id: draftId,
			format,
		});
		return res.data;
	});
}
