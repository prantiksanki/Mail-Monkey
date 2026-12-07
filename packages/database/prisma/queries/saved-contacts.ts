import { db } from "../client";
import type { Prisma } from "../generated/client";

/**
 * The user's address book (name ↔ email) plus name lookup across it and the
 * mailbox's email directory, used by the assistant to resolve "send mail to
 * <name>". Callers must scope by the signed-in user / their mailbox.
 */

export async function listSavedContacts(
	userId: string,
	opts: { search?: string; limit: number; offset: number },
) {
	const search = opts.search?.trim();
	const where: Prisma.SavedContactWhereInput = {
		userId,
		...(search
			? {
					OR: [
						{ name: { contains: search, mode: "insensitive" } },
						{ email: { contains: search, mode: "insensitive" } },
					],
				}
			: {}),
	};
	const [rows, total] = await Promise.all([
		db.savedContact.findMany({
			where,
			orderBy: { name: "asc" },
			skip: opts.offset,
			take: opts.limit,
		}),
		db.savedContact.count({ where }),
	]);
	return { rows, total };
}

/** Saves a contact; saving an address again updates its name. */
export async function saveContact(userId: string, name: string, email: string) {
	return db.savedContact.upsert({
		where: { userId_email: { userId, email } },
		create: { userId, name, email },
		update: { name },
	});
}

export async function updateSavedContact(
	userId: string,
	id: string,
	data: { name: string; email: string },
) {
	const { count } = await db.savedContact.updateMany({
		where: { id, userId },
		data,
	});
	return count > 0;
}

export async function deleteSavedContact(userId: string, id: string) {
	const { count } = await db.savedContact.deleteMany({
		where: { id, userId },
	});
	return count > 0;
}

/**
 * Saved-contact names for one-person conversations (organization id → name).
 * Company chats with several senders keep their own name.
 */
export async function savedContactNamesForOrganizations(
	userId: string,
	mailboxId: string,
	organizationIds: string[],
): Promise<Map<string, string>> {
	const orgs = await db.emailOrganization.findMany({
		where: { mailboxId, id: { in: organizationIds } },
		select: {
			id: true,
			senders: { select: { normalizedEmail: true }, take: 2 },
		},
	});
	const emailByOrg = new Map<string, string>();
	for (const org of orgs) {
		const [first, second] = org.senders;
		if (first && !second) {
			emailByOrg.set(org.id, first.normalizedEmail);
		}
	}
	if (emailByOrg.size === 0) {
		return new Map();
	}
	const contacts = await db.savedContact.findMany({
		where: { userId, email: { in: [...emailByOrg.values()] } },
		select: { email: true, name: true },
	});
	const nameByEmail = new Map(contacts.map((c) => [c.email, c.name]));
	const names = new Map<string, string>();
	for (const [orgId, email] of emailByOrg) {
		const name = nameByEmail.get(email);
		if (name) {
			names.set(orgId, name);
		}
	}
	return names;
}

export interface ContactMatch {
	name: string;
	email: string;
	/** "saved" = the user's address book; "history" = past emails. */
	source: "saved" | "history";
	emailCount: number;
	lastEmailAt: Date | null;
}

/**
 * People whose name (or address) matches `query`: the saved address book
 * first, then everyone in the mailbox's email history. Every word of the
 * query must appear ("sanyam goyal" matches "Goyal, Sanyam").
 */
export async function findContactsByName(
	userId: string,
	mailboxId: string,
	query: string,
	limit = 5,
): Promise<ContactMatch[]> {
	const words = query
		.toLowerCase()
		.split(/\s+/)
		.map((w) => w.replace(/[^\p{L}\p{N}@._+-]/gu, ""))
		.filter((w) => w.length > 0)
		.slice(0, 5);
	if (words.length === 0) {
		return [];
	}
	const compact = words.join("");

	const nameMatch = (field: "name" | "displayName" | "customName") => ({
		AND: words.map((w) => ({
			[field]: { contains: w, mode: "insensitive" as const },
		})),
	});

	const [saved, senders] = await Promise.all([
		db.savedContact.findMany({
			where: {
				userId,
				OR: [
					nameMatch("name"),
					{ email: { contains: compact, mode: "insensitive" } },
				],
			},
			take: limit,
		}),
		db.emailSender.findMany({
			where: {
				mailboxId,
				OR: [
					nameMatch("customName"),
					nameMatch("displayName"),
					{
						normalizedEmail: {
							contains: compact,
							mode: "insensitive",
						},
					},
				],
			},
			include: { _count: { select: { emails: true } } },
			orderBy: { emails: { _count: "desc" } },
			take: limit * 2,
		}),
	]);

	const latest =
		senders.length > 0
			? await db.email.groupBy({
					by: ["senderIdentityId"],
					where: {
						mailboxId,
						senderIdentityId: { in: senders.map((s) => s.id) },
					},
					_max: { internalDate: true },
				})
			: [];
	const latestBy = new Map(
		latest.map((l) => [l.senderIdentityId, l._max.internalDate]),
	);

	const matches: ContactMatch[] = [];
	const seen = new Set<string>();
	for (const c of saved) {
		seen.add(c.email);
		const history = senders.find((s) => s.normalizedEmail === c.email);
		matches.push({
			name: c.name,
			email: c.email,
			source: "saved",
			emailCount: history?._count.emails ?? 0,
			lastEmailAt: history ? (latestBy.get(history.id) ?? null) : null,
		});
	}
	for (const s of senders) {
		if (seen.has(s.normalizedEmail)) {
			continue;
		}
		seen.add(s.normalizedEmail);
		matches.push({
			name: s.customName || s.displayName || s.normalizedEmail,
			email: s.normalizedEmail,
			source: "history",
			emailCount: s._count.emails,
			lastEmailAt: latestBy.get(s.id) ?? null,
		});
	}
	return matches.slice(0, limit * 2);
}
