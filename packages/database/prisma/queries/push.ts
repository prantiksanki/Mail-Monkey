import { db } from "../client";
import type { Prisma } from "../generated/client";

/**
 * Push-notification devices and the "notified once" log. Callers scope by the
 * signed-in user / the mailbox's owner.
 */

/**
 * Registers (or refreshes) a device token for this user. A token is unique to
 * one phone, so if another account signed in on it before, it moves here —
 * mail for the previous account is never pushed to this user's session.
 */
export async function upsertPushDevice(input: {
	userId: string;
	token: string;
	platform: string;
	deviceName?: string | null;
	enabled?: boolean;
}) {
	return db.pushDevice.upsert({
		where: { token: input.token },
		create: {
			userId: input.userId,
			token: input.token,
			platform: input.platform,
			deviceName: input.deviceName ?? null,
			enabled: input.enabled ?? true,
		},
		update: {
			userId: input.userId,
			platform: input.platform,
			deviceName: input.deviceName ?? null,
			...(input.enabled === undefined ? {} : { enabled: input.enabled }),
		},
	});
}

/** Removes a token (logout); only the owner can remove it. */
export async function removePushDevice(userId: string, token: string) {
	const { count } = await db.pushDevice.deleteMany({
		where: { userId, token },
	});
	return count > 0;
}

export async function getPushDevice(userId: string, token: string) {
	return db.pushDevice.findFirst({ where: { userId, token } });
}

/** Tokens to notify for a user (switched-on devices only). */
export async function listEnabledPushTokens(userId: string) {
	const rows = await db.pushDevice.findMany({
		where: { userId, enabled: true },
		select: { token: true },
	});
	return rows.map((r) => r.token);
}

/** Drops tokens FCM reported as no longer valid. */
export async function deletePushTokens(tokens: string[]) {
	if (tokens.length === 0) {
		return 0;
	}
	const { count } = await db.pushDevice.deleteMany({
		where: { token: { in: tokens } },
	});
	return count;
}

/**
 * Claims the right to notify about one email. Returns true for exactly one
 * caller, ever — the unique (mailbox, message) row makes repeated syncs,
 * webhooks and multiple servers safe.
 */
export async function claimEmailPush(mailboxId: string, messageId: string) {
	const { count } = await db.emailPushLog.createMany({
		data: [{ mailboxId, messageId }],
		skipDuplicates: true,
	});
	return count === 1;
}

/** Name and conversation for a notification (custom names first). */
export async function getEmailPushContext(
	mailboxId: string,
	messageId: string,
) {
	return db.email.findFirst({
		where: { id: messageId, mailboxId },
		select: {
			organizationId: true,
			senderIdentity: { select: { customName: true, displayName: true } },
			organization: {
				select: { customName: true, name: true, kind: true },
			},
		},
	});
}

/** The user's notification preferences (null = never saved → defaults). */
export async function getNotificationPreference(userId: string) {
	return db.notificationPreference.findUnique({ where: { userId } });
}

export async function saveNotificationPreference(
	userId: string,
	data: Omit<
		Prisma.NotificationPreferenceUncheckedCreateInput,
		"id" | "userId" | "updatedAt"
	>,
) {
	return db.notificationPreference.upsert({
		where: { userId },
		create: { ...data, userId },
		update: data,
	});
}

/** Claims one calendar reminder (true for exactly one caller). */
export async function claimCalendarReminder(
	mailboxId: string,
	eventId: string,
	remindAt: Date,
) {
	const { count } = await db.calendarReminderLog.createMany({
		data: [{ mailboxId, eventId, remindAt }],
		skipDuplicates: true,
	});
	return count === 1;
}
