import {
	getPushDevice,
	removePushDevice,
	saveNotificationPreference,
	upsertPushDevice,
} from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../orpc/procedures";
import { isPushConfigured } from "./lib/fcm";
import { DEFAULT_PREFS } from "./lib/preferences";
import { loadNotificationPrefs } from "./lib/send-to-user";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:mm");
const timeZone = z
	.string()
	.max(64)
	.refine((tz) => {
		try {
			new Intl.DateTimeFormat("en", { timeZone: tz });
			return true;
		} catch {
			return false;
		}
	}, "Unknown timezone");

/** Every field optional: clients send only what changed. */
const preferencesInput = z.object({
	enabled: z.boolean().optional(),
	newEmail: z.boolean().optional(),
	importantOnly: z.boolean().optional(),
	calendarReminders: z.boolean().optional(),
	ruleAlerts: z.boolean().optional(),
	sound: z.boolean().optional(),
	soundName: z.enum(["default", "none"]).optional(),
	vibration: z.boolean().optional(),
	preview: z.enum(["full", "sender", "minimal"]).optional(),
	quietHoursEnabled: z.boolean().optional(),
	quietStart: hhmm.optional(),
	quietEnd: hhmm.optional(),
	timeZone: timeZone.optional(),
	mutedSenders: z
		.array(z.string().trim().toLowerCase().email().max(320))
		.max(500)
		.optional(),
	mutedCategories: z
		.array(z.string().trim().min(1).max(200))
		.max(200)
		.optional(),
});

const tokenInput = z.string().trim().min(10).max(4096);

/** Registers this phone for new-mail notifications (or refreshes its token). */
const registerDevice = protectedProcedure
	.route({
		method: "POST",
		path: "/push/devices",
		tags: ["Push"],
		summary: "Register a device for push notifications",
	})
	.input(
		z.object({
			token: tokenInput,
			platform: z.enum(["android", "ios"]),
			deviceName: z.string().trim().max(120).optional(),
			/** Omit to keep the device's current on/off setting. */
			enabled: z.boolean().optional(),
		}),
	)
	.handler(async ({ input, context }) => {
		const device = await upsertPushDevice({
			userId: context.user.id,
			token: input.token,
			platform: input.platform,
			deviceName: input.deviceName,
			enabled: input.enabled,
		});
		return { enabled: device.enabled, configured: isPushConfigured() };
	});

/** Stops notifications on this phone (logout or account switch). */
const unregisterDevice = protectedProcedure
	.route({
		method: "POST",
		path: "/push/devices/unregister",
		tags: ["Push"],
		summary: "Unregister a device",
	})
	.input(z.object({ token: tokenInput }))
	.handler(async ({ input, context }) => {
		await removePushDevice(context.user.id, input.token);
		return { success: true };
	});

/** Whether the server can send push, and this device's on/off setting. */
const pushStatus = protectedProcedure
	.route({
		method: "GET",
		path: "/push/status",
		tags: ["Push"],
		summary: "Push notification status",
	})
	.input(z.object({ token: z.string().max(4096).optional() }))
	.handler(async ({ input, context }) => {
		const device = input.token
			? await getPushDevice(context.user.id, input.token)
			: null;
		return {
			configured: isPushConfigured(),
			registered: !!device,
			enabled: device?.enabled ?? false,
		};
	});

/** Notification preferences (shared by the website and every device). */
const getPreferences = protectedProcedure
	.route({
		method: "GET",
		path: "/push/preferences",
		tags: ["Push"],
		summary: "Get notification preferences",
	})
	.handler(async ({ context }) => ({
		preferences: await loadNotificationPrefs(context.user.id),
		configured: isPushConfigured(),
	}));

const updatePreferences = protectedProcedure
	.route({
		method: "POST",
		path: "/push/preferences",
		tags: ["Push"],
		summary: "Update notification preferences",
	})
	.input(preferencesInput)
	.handler(async ({ input, context }) => {
		const current = await loadNotificationPrefs(context.user.id);
		const next = { ...DEFAULT_PREFS, ...current, ...input };
		const saved = await saveNotificationPreference(context.user.id, {
			enabled: next.enabled,
			newEmail: next.newEmail,
			importantOnly: next.importantOnly,
			calendarReminders: next.calendarReminders,
			ruleAlerts: next.ruleAlerts,
			sound: next.sound,
			soundName: next.soundName,
			vibration: next.vibration,
			preview: next.preview,
			quietHoursEnabled: next.quietHoursEnabled,
			quietStart: next.quietStart,
			quietEnd: next.quietEnd,
			timeZone: next.timeZone,
			mutedSenders: [...new Set(next.mutedSenders)],
			mutedCategories: [...new Set(next.mutedCategories)],
		});
		return { preferences: { ...DEFAULT_PREFS, ...saved } };
	});

export const pushRouter = {
	preferences: getPreferences,
	updatePreferences,
	registerDevice,
	unregisterDevice,
	status: pushStatus,
};
