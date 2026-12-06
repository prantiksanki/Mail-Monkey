import { db } from "../client";
import type { Prisma } from "../generated/client";

export type OffDutyData = Omit<
	Prisma.OffDutySettingsUncheckedCreateInput,
	"id" | "userId" | "updatedAt"
>;

export async function getOffDutySettings(userId: string) {
	return db.offDutySettings.findUnique({ where: { userId } });
}

export async function saveOffDutySettings(
	userId: string,
	data: Partial<OffDutyData>,
) {
	return db.offDutySettings.upsert({
		where: { userId },
		create: { ...data, userId },
		update: data,
	});
}

/**
 * Claims the right to auto-reply to one sender. True for exactly one caller
 * per cooldown window, so repeated syncs, webhooks and servers can't double
 * send. A sender answered longer ago than `cooldownHours` is claimable again.
 */
export async function claimOffDutyReply(
	userId: string,
	senderEmail: string,
	cooldownHours: number,
	now: Date = new Date(),
) {
	const sender = senderEmail.trim().toLowerCase();
	const cutoff = new Date(now.getTime() - cooldownHours * 3_600_000);
	const created = await db.offDutyReplyLog.createMany({
		data: [{ userId, senderEmail: sender, repliedAt: now }],
		skipDuplicates: true,
	});
	if (created.count === 1) {
		return true;
	}
	const { count } = await db.offDutyReplyLog.updateMany({
		where: { userId, senderEmail: sender, repliedAt: { lt: cutoff } },
		data: { repliedAt: now },
	});
	return count === 1;
}

/** Lets a failed send be retried on the next sync. */
export async function releaseOffDutyReply(userId: string, senderEmail: string) {
	await db.offDutyReplyLog.deleteMany({
		where: { userId, senderEmail: senderEmail.trim().toLowerCase() },
	});
}

/** Starting a new off-duty period answers everyone afresh. */
export async function clearOffDutyReplyLog(userId: string) {
	await db.offDutyReplyLog.deleteMany({ where: { userId } });
}
