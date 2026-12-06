import {
	clearOffDutyReplyLog,
	getOffDutySettings,
	saveOffDutySettings,
} from "@repo/database";
import { z } from "zod";
import { protectedProcedure } from "../../orpc/procedures";
import { isOffDutyActive } from "./lib/decision";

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

const DEFAULTS = {
	enabled: false,
	subject: "Out of office",
	body: "",
	startsAt: null as Date | null,
	endsAt: null as Date | null,
	includeReturnDate: true,
	replyTo: "everyone" as "everyone" | "contacts",
	cooldownHours: 24,
	timeZone: "UTC",
};

type Row = Awaited<ReturnType<typeof getOffDutySettings>>;

const present = (row: Row) => {
	const s = row
		? {
				enabled: row.enabled,
				subject: row.subject,
				body: row.body,
				startsAt: row.startsAt,
				endsAt: row.endsAt,
				includeReturnDate: row.includeReturnDate,
				replyTo: (row.replyTo === "contacts"
					? "contacts"
					: "everyone") as "everyone" | "contacts",
				cooldownHours: row.cooldownHours,
				timeZone: row.timeZone,
			}
		: DEFAULTS;
	return {
		settings: {
			...s,
			startsAt: s.startsAt?.toISOString() ?? null,
			endsAt: s.endsAt?.toISOString() ?? null,
		},
		/** Enabled and inside its date window right now. */
		active: isOffDutyActive(s, new Date()),
	};
};

const getSettings = protectedProcedure
	.route({
		method: "GET",
		path: "/off-duty",
		tags: ["Off duty"],
		summary: "Get off-duty (out-of-office) settings",
	})
	.handler(async ({ context }) =>
		present(await getOffDutySettings(context.user.id)),
	);

const input = z.object({
	enabled: z.boolean().optional(),
	subject: z.string().trim().max(200).optional(),
	body: z.string().max(5000).optional(),
	startsAt: z.coerce.date().nullable().optional(),
	endsAt: z.coerce.date().nullable().optional(),
	includeReturnDate: z.boolean().optional(),
	replyTo: z.enum(["everyone", "contacts"]).optional(),
	cooldownHours: z.number().int().min(1).max(720).optional(),
	timeZone: timeZone.optional(),
});

const updateSettings = protectedProcedure
	.route({
		method: "POST",
		path: "/off-duty",
		tags: ["Off duty"],
		summary: "Update off-duty (out-of-office) settings",
	})
	.input(input)
	.handler(async ({ input, context }) => {
		const userId = context.user.id;
		const current = await getOffDutySettings(userId);
		const startsAt =
			input.startsAt !== undefined ? input.startsAt : current?.startsAt;
		const endsAt =
			input.endsAt !== undefined ? input.endsAt : current?.endsAt;
		if (startsAt && endsAt && endsAt <= startsAt) {
			throw new Error("The end date must be after the start date.");
		}
		const turningOn = input.enabled === true && !current?.enabled;
		const saved = await saveOffDutySettings(userId, {
			...input,
			...(turningOn ? { activatedAt: new Date() } : {}),
		});
		// A new off-duty period answers everyone afresh.
		if (turningOn) {
			await clearOffDutyReplyLog(userId);
		}
		return present(saved);
	});

export const offDutyRouter = {
	get: getSettings,
	update: updateSettings,
};
