import { logger } from "@repo/logs";
import { google } from "googleapis";

/**
 * Firebase Cloud Messaging (HTTP v1) sender. Credentials come only from the
 * server environment: `FCM_SERVICE_ACCOUNT_JSON` holds the Firebase service
 * account key (raw JSON or base64 of it). Nothing here reaches the apps.
 */

interface ServiceAccount {
	project_id: string;
	client_email: string;
	private_key: string;
}

let cachedAccount: ServiceAccount | null | undefined;

function serviceAccount(): ServiceAccount | null {
	if (cachedAccount !== undefined) {
		return cachedAccount;
	}
	const raw = process.env.FCM_SERVICE_ACCOUNT_JSON?.trim();
	if (!raw) {
		cachedAccount = null;
		return null;
	}
	try {
		const json = raw.startsWith("{")
			? raw
			: Buffer.from(raw, "base64").toString("utf-8");
		const parsed = JSON.parse(json) as ServiceAccount;
		cachedAccount =
			parsed.project_id && parsed.client_email && parsed.private_key
				? parsed
				: null;
	} catch {
		logger.error("[fcm] FCM_SERVICE_ACCOUNT_JSON is not valid JSON");
		cachedAccount = null;
	}
	return cachedAccount;
}

/** True when push notifications can be sent from this server. */
export function isPushConfigured(): boolean {
	return serviceAccount() !== null;
}

let auth: InstanceType<typeof google.auth.GoogleAuth> | null = null;

async function accessToken(account: ServiceAccount): Promise<string> {
	auth ??= new google.auth.GoogleAuth({
		credentials: {
			client_email: account.client_email,
			private_key: account.private_key,
		},
		scopes: ["https://www.googleapis.com/auth/firebase.messaging"],
	});
	const token = await auth.getAccessToken();
	if (!token) {
		throw new Error("Could not get an FCM access token");
	}
	return token;
}

export interface PushMessage {
	title: string;
	body: string;
	/** String key/values delivered to the app (navigation target). */
	data: Record<string, string>;
	/** Same tag replaces an earlier notification instead of stacking. */
	tag?: string;
	/** Android channel (sound/vibration combination); default "new_mail". */
	channelId?: string;
	/** Quiet hours: no sound on iOS either. */
	silent?: boolean;
}

export type PushResult = "sent" | "invalid-token" | "failed";

/** Sends one notification to one device token. */
export async function sendPush(
	token: string,
	message: PushMessage,
): Promise<PushResult> {
	const account = serviceAccount();
	if (!account) {
		return "failed";
	}
	const response = await fetch(
		`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`,
		{
			method: "POST",
			headers: {
				authorization: `Bearer ${await accessToken(account)}`,
				"content-type": "application/json",
			},
			body: JSON.stringify({
				message: {
					token,
					notification: { title: message.title, body: message.body },
					data: message.data,
					android: {
						priority: "high",
						notification: {
							channel_id: message.channelId ?? "new_mail",
							...(message.tag ? { tag: message.tag } : {}),
							click_action: "FLUTTER_NOTIFICATION_CLICK",
						},
					},
					apns: {
						headers: { "apns-priority": "10" },
						payload: {
							aps: message.silent ? {} : { sound: "default" },
						},
					},
				},
			}),
		},
	);
	if (response.ok) {
		return "sent";
	}
	const text = await response.text();
	// Token was uninstalled/rotated: FCM says UNREGISTERED (404) or the token
	// is malformed (400 INVALID_ARGUMENT mentioning the token).
	if (
		response.status === 404 ||
		text.includes("UNREGISTERED") ||
		(response.status === 400 && /registration token/i.test(text))
	) {
		return "invalid-token";
	}
	logger.warn("[fcm] send failed", {
		status: response.status,
		error: text.slice(0, 300),
	});
	return "failed";
}
