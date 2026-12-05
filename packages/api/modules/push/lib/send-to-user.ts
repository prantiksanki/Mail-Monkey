import {
	deletePushTokens,
	getNotificationPreference,
	listEnabledPushTokens,
} from "@repo/database";
import { logger } from "@repo/logs";
import { isPushConfigured, type PushMessage, sendPush } from "./fcm";
import { DEFAULT_PREFS, type NotificationPrefs } from "./preferences";

/** The user's saved preferences, or the defaults. */
export async function loadNotificationPrefs(
	userId: string,
): Promise<NotificationPrefs> {
	const row = await getNotificationPreference(userId);
	return row ? { ...DEFAULT_PREFS, ...row } : DEFAULT_PREFS;
}

/**
 * Sends one notification to every switched-on device of one user; drops
 * tokens FCM says are dead. Returns how many devices received it.
 */
export async function sendToUser(
	userId: string,
	message: PushMessage,
): Promise<number> {
	if (!isPushConfigured()) {
		return 0;
	}
	const tokens = await listEnabledPushTokens(userId);
	let sent = 0;
	const invalid: string[] = [];
	for (const token of tokens) {
		try {
			const result = await sendPush(token, message);
			if (result === "sent") {
				sent++;
			} else if (result === "invalid-token") {
				invalid.push(token);
			}
		} catch (error) {
			logger.warn("[push] send threw", {
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}
	if (invalid.length > 0) {
		await deletePushTokens(invalid);
	}
	return sent;
}
