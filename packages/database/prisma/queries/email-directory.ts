import { db } from "../client";
import { Prisma } from "../generated/client";

/**
 * Queries behind the conversational inbox: the per-mailbox email directory
 * (senders and organizations), organization "conversations", and cached AI
 * summaries. Every query is scoped by mailboxId; callers must verify the
 * mailbox belongs to the signed-in user first.
 */

/** Mail that shouldn't appear in conversations. */
const HIDDEN_LABELS = ["TRASH", "SPAM", "DRAFT"];

const visibleEmail = (mailboxId: string) => ({
	mailboxId,
	NOT: { labelIds: { hasSome: HIDDEN_LABELS } },
});

// ── Indexing ────────────────────────────────────────────────────────────────

export async function findUnindexedEmails(mailboxId: string, limit: number) {
	return db.email.findMany({
		where: { mailboxId, directoryIndexedAt: null },
		select: { id: true, from: true, fromEmail: true, to: true },
		orderBy: { internalDate: "desc" },
		take: limit,
	});
}

export interface DirectoryOrganizationInput {
	key: string;
	kind: string;
	name: string;
	domain: string | null;
}

/** Inserts missing organizations and returns key → id for all of them. */
export async function upsertEmailOrganizations(
	mailboxId: string,
	orgs: DirectoryOrganizationInput[],
): Promise<Map<string, string>> {
	if (orgs.length === 0) {
		return new Map();
	}
	await db.emailOrganization.createMany({
		data: orgs.map((o) => ({ mailboxId, ...o })),
		skipDuplicates: true,
	});
	const rows = await db.emailOrganization.findMany({
		where: { mailboxId, key: { in: orgs.map((o) => o.key) } },
		select: { id: true, key: true },
	});
	return new Map(rows.map((r) => [r.key, r.id]));
}

export interface DirectorySenderInput {
	normalizedEmail: string;
	displayName: string | null;
	domain: string;
	organizationId: string;
}

/** Inserts missing senders and returns normalizedEmail → id. */
export async function upsertEmailSenders(
	mailboxId: string,
	senders: DirectorySenderInput[],
): Promise<Map<string, string>> {
	if (senders.length === 0) {
		return new Map();
	}
	await db.emailSender.createMany({
		data: senders.map((s) => ({ mailboxId, ...s })),
		skipDuplicates: true,
	});
	const rows = await db.emailSender.findMany({
		where: {
			mailboxId,
			normalizedEmail: { in: senders.map((s) => s.normalizedEmail) },
		},
		select: { id: true, normalizedEmail: true, displayName: true },
	});
	// Fill in a display name the first time one is seen.
	const named = new Map(
		senders.map((s) => [s.normalizedEmail, s.displayName]),
	);
	await Promise.all(
		rows
			.filter((r) => !r.displayName && named.get(r.normalizedEmail))
			.map((r) =>
				db.emailSender.update({
					where: { id: r.id },
					data: { displayName: named.get(r.normalizedEmail) },
				}),
			),
	);
	return new Map(rows.map((r) => [r.normalizedEmail, r.id]));
}

export interface DirectoryAssignment {
	emailIds: string[];
	senderIdentityId: string | null;
	organizationId: string | null;
	isOutgoing: boolean;
}

/**
 * Links emails to their sender/organization in one bulk UPDATE (a single
 * round-trip — no long transaction that a slow connection could time out).
 * Never touches threadId or bodies.
 */
export async function assignEmailsToDirectory(
	mailboxId: string,
	groups: DirectoryAssignment[],
) {
	const rows = groups.flatMap((g) =>
		g.emailIds.map(
			(id) =>
				Prisma.sql`(${id}::text, ${g.senderIdentityId}::text, ${g.organizationId}::text, ${g.isOutgoing}::boolean)`,
		),
	);
	if (rows.length === 0) {
		return;
	}
	await db.$executeRaw`
		UPDATE "email" AS e
		SET "senderIdentityId" = v.sid,
			"organizationId" = v.oid,
			"isOutgoing" = v.outgoing,
			"directoryIndexedAt" = NOW()
		FROM (VALUES ${Prisma.join(rows)}) AS v(id, sid, oid, outgoing)
		WHERE e."id" = v.id AND e."mailboxId" = ${mailboxId}`;
}

// ── Conversations (organization level) ─────────────────────────────────────

export interface ConversationListItem {
	organizationId: string;
	/** Custom name if the user renamed it, else the derived name. */
	name: string;
	originalName: string;
	kind: string;
	domain: string | null;
	avatarUrl: string | null;
	latestAt: Date;
	latestEmailId: string;
	latestSubject: string;
	latestPreview: string;
	latestSummary: string | null;
	latestFrom: string;
	latestIsOutgoing: boolean;
	totalCount: number;
	unreadCount: number;
	hasImportant: boolean;
}

/**
 * One row per organization, newest conversation first — the WhatsApp-style
 * inbox. Grouping is by organization only; provider threads stay intact.
 */
export async function listEmailConversations(
	mailboxId: string,
	opts: {
		search?: string;
		/** Addresses that also match `search` (saved contacts' names). */
		searchEmails?: string[];
		limit: number;
		offset: number;
		/** Extra email filter (category tab): only matching emails count. */
		where?: Prisma.EmailWhereInput;
		/**
		 * With `where`: it only decides which organizations qualify; their
		 * latest message, ordering and counts then use ALL visible mail.
		 */
		membershipOnly?: boolean;
	},
): Promise<{ items: ConversationListItem[]; total: number }> {
	const search = opts.search?.trim();
	let orgFilter: string[] | undefined;
	if (search) {
		const matches = await db.emailOrganization.findMany({
			where: {
				mailboxId,
				OR: [
					{ name: { contains: search, mode: "insensitive" } },
					{ customName: { contains: search, mode: "insensitive" } },
					{ domain: { contains: search, mode: "insensitive" } },
					{
						senders: {
							some: {
								normalizedEmail: {
									in: opts.searchEmails ?? [],
								},
							},
						},
					},
					{
						senders: {
							some: {
								OR: [
									{
										normalizedEmail: {
											contains: search,
											mode: "insensitive",
										},
									},
									{
										displayName: {
											contains: search,
											mode: "insensitive",
										},
									},
									{
										customName: {
											contains: search,
											mode: "insensitive",
										},
									},
								],
							},
						},
					},
				],
			},
			select: { id: true },
		});
		orgFilter = matches.map((m) => m.id);
		if (orgFilter.length === 0) {
			return { items: [], total: 0 };
		}
	}

	const blocked = await getBlockedSenderEmails(mailboxId);
	if (opts.where && opts.membershipOnly) {
		const qualifying = await db.email.groupBy({
			by: ["organizationId"],
			where: {
				AND: [
					visibleEmail(mailboxId),
					{
						organizationId: orgFilter
							? { in: orgFilter }
							: { not: null },
					},
					opts.where,
				],
			},
		});
		const ids = qualifying
			.map((q) => q.organizationId)
			.filter((id): id is string => Boolean(id));
		if (ids.length === 0) {
			return { items: [], total: 0 };
		}
		orgFilter = ids;
	}

	const base: Prisma.EmailWhereInput = {
		AND: [
			visibleEmail(mailboxId),
			{ organizationId: orgFilter ? { in: orgFilter } : { not: null } },
			...(opts.where && !opts.membershipOnly ? [opts.where] : []),
			...(blocked.length > 0
				? [
						{
							NOT: {
								senderIdentity: {
									normalizedEmail: { in: blocked },
								},
							},
						},
					]
				: []),
		],
	};
	const [latest, unread, important] = await Promise.all([
		db.email.groupBy({
			by: ["organizationId"],
			where: base,
			_max: { internalDate: true },
			_count: { _all: true },
		}),
		db.email.groupBy({
			by: ["organizationId"],
			where: { AND: [base, { isUnread: true, isOutgoing: false }] },
			_count: { _all: true },
		}),
		db.email.groupBy({
			by: ["organizationId"],
			where: {
				AND: [
					base,
					{
						isUnread: true,
						isOutgoing: false,
						labelIds: { has: "IMPORTANT" },
					},
				],
			},
			_count: { _all: true },
		}),
	]);

	const unreadBy = new Map(
		unread.map((u) => [u.organizationId, u._count._all]),
	);
	const importantBy = new Set(important.map((i) => i.organizationId));
	const sorted = latest
		.filter((l) => l.organizationId && l._max.internalDate)
		.sort(
			(a, b) =>
				(b._max.internalDate?.getTime() ?? 0) -
				(a._max.internalDate?.getTime() ?? 0),
		);
	const page = sorted.slice(opts.offset, opts.offset + opts.limit);
	const ids = page.map((p) => p.organizationId as string);
	if (ids.length === 0) {
		return { items: [], total: sorted.length };
	}

	const [orgs, newest] = await Promise.all([
		db.emailOrganization.findMany({
			where: { mailboxId, id: { in: ids } },
		}),
		db.email.findMany({
			where: { AND: [base, { organizationId: { in: ids } }] },
			orderBy: { internalDate: "desc" },
			distinct: ["organizationId"],
			select: {
				id: true,
				organizationId: true,
				internalDate: true,
				subject: true,
				snippet: true,
				aiSummary: true,
				from: true,
				isOutgoing: true,
			},
		}),
	]);
	const orgBy = new Map(orgs.map((o) => [o.id, o]));
	const newestBy = new Map(newest.map((n) => [n.organizationId, n]));

	const items: ConversationListItem[] = [];
	for (const p of page) {
		const id = p.organizationId as string;
		const org = orgBy.get(id);
		const last = newestBy.get(id);
		if (!org || !last) {
			continue;
		}
		items.push({
			organizationId: id,
			name: org.customName || org.name,
			originalName: org.name,
			kind: org.kind,
			domain: org.domain,
			avatarUrl: org.avatarUrl,
			latestAt: last.internalDate,
			latestEmailId: last.id,
			latestSubject: last.subject,
			latestPreview: last.snippet,
			latestSummary: last.aiSummary,
			latestFrom: last.from,
			latestIsOutgoing: last.isOutgoing ?? false,
			totalCount: p._count._all,
			unreadCount: unreadBy.get(id) ?? 0,
			hasImportant: importantBy.has(id),
		});
	}
	return { items, total: sorted.length };
}

export async function getEmailOrganizationWithSenders(
	mailboxId: string,
	organizationId: string,
) {
	const org = await db.emailOrganization.findFirst({
		where: { id: organizationId, mailboxId },
		include: {
			senders: {
				orderBy: { normalizedEmail: "asc" },
				include: { _count: { select: { emails: true } } },
			},
			_count: { select: { emails: true } },
		},
	});
	return org;
}

/**
 * Real activity numbers for the sender panel: distinct threads, last email
 * received (incoming only), and last email per sender address.
 */
export async function getOrganizationActivity(
	mailboxId: string,
	organizationId: string,
) {
	const where = { ...visibleEmail(mailboxId), organizationId };
	const [threads, lastReceived, bySender] = await Promise.all([
		db.email.groupBy({ by: ["threadId"], where }),
		db.email.aggregate({
			where: { ...where, isOutgoing: false },
			_max: { internalDate: true },
		}),
		db.email.groupBy({
			by: ["senderIdentityId"],
			where: { ...where, senderIdentityId: { not: null } },
			_max: { internalDate: true },
		}),
	]);
	return {
		threadCount: threads.length,
		lastReceivedAt: lastReceived._max.internalDate,
		lastEmailBySender: new Map(
			bySender.map((s) => [
				s.senderIdentityId as string,
				s._max.internalDate,
			]),
		),
	};
}

export async function listEmailSenders(
	mailboxId: string,
	opts: {
		search?: string;
		organizationId?: string;
		limit: number;
		offset: number;
	},
) {
	const search = opts.search?.trim();
	const where = {
		mailboxId,
		...(opts.organizationId ? { organizationId: opts.organizationId } : {}),
		...(search
			? {
					OR: [
						{
							normalizedEmail: {
								contains: search,
								mode: "insensitive" as const,
							},
						},
						{
							displayName: {
								contains: search,
								mode: "insensitive" as const,
							},
						},
						{
							customName: {
								contains: search,
								mode: "insensitive" as const,
							},
						},
						{
							domain: {
								contains: search,
								mode: "insensitive" as const,
							},
						},
					],
				}
			: {}),
	};
	const [rows, total] = await Promise.all([
		db.emailSender.findMany({
			where,
			orderBy: [{ displayName: "asc" }, { normalizedEmail: "asc" }],
			skip: opts.offset,
			take: opts.limit,
			include: {
				organization: {
					select: {
						id: true,
						name: true,
						customName: true,
						kind: true,
					},
				},
				_count: { select: { emails: true } },
			},
		}),
		db.emailSender.count({ where }),
	]);
	return { rows, total };
}

/** Messages of one organization conversation, newest first (cursor = date). */
export async function listConversationEmails(
	mailboxId: string,
	organizationId: string,
	opts: { search?: string; before?: Date; limit: number },
) {
	const search = opts.search?.trim();
	return db.email.findMany({
		where: {
			...visibleEmail(mailboxId),
			organizationId,
			...(opts.before ? { internalDate: { lt: opts.before } } : {}),
			...(search
				? {
						OR: [
							{
								subject: {
									contains: search,
									mode: "insensitive",
								},
							},
							{
								snippet: {
									contains: search,
									mode: "insensitive",
								},
							},
							{
								aiSummary: {
									contains: search,
									mode: "insensitive",
								},
							},
							{
								bodyText: {
									contains: search,
									mode: "insensitive",
								},
							},
						],
					}
				: {}),
		},
		orderBy: { internalDate: "desc" },
		take: opts.limit,
		select: {
			id: true,
			threadId: true,
			from: true,
			fromEmail: true,
			to: true,
			subject: true,
			snippet: true,
			aiSummary: true,
			aiSummaryStatus: true,
			isUnread: true,
			isOutgoing: true,
			labelIds: true,
			internalDate: true,
			attachmentCount: true,
			attachments: true,
			senderIdentity: {
				select: {
					displayName: true,
					customName: true,
					normalizedEmail: true,
				},
			},
		},
	});
}

export async function listUnreadConversationEmailIds(
	mailboxId: string,
	organizationId: string,
	limit: number,
) {
	const rows = await db.email.findMany({
		where: {
			...visibleEmail(mailboxId),
			organizationId,
			isUnread: true,
		},
		select: { id: true },
		take: limit,
	});
	return rows.map((r) => r.id);
}

/** Marks many emails read in one statement (drops the UNREAD label too). */
export async function markEmailsRead(mailboxId: string, ids: string[]) {
	if (ids.length === 0) {
		return;
	}
	await db.$executeRaw`UPDATE "email" SET "isUnread" = false, "labelIds" = array_remove("labelIds", 'UNREAD') WHERE "mailboxId" = ${mailboxId} AND "id" = ANY(${ids}::text[])`;
}

// ── Contact names & blocking ────────────────────────────────────────────────

/** Sets (or clears, with null) the user's name for a conversation. */
export async function renameEmailOrganization(
	mailboxId: string,
	organizationId: string,
	customName: string | null,
) {
	const { count } = await db.emailOrganization.updateMany({
		where: { id: organizationId, mailboxId },
		data: { customName },
	});
	return count > 0;
}

/** Sets (or clears, with null) the user's name for one sender address. */
export async function renameEmailSender(
	mailboxId: string,
	senderId: string,
	customName: string | null,
) {
	const { count } = await db.emailSender.updateMany({
		where: { id: senderId, mailboxId },
		data: { customName },
	});
	return count > 0;
}

export async function getBlockedSenderEmails(mailboxId: string) {
	const rows = await db.blockedSender.findMany({
		where: { mailboxId },
		select: { email: true },
	});
	return rows.map((r) => r.email);
}

export async function listBlockedSenders(mailboxId: string) {
	return db.blockedSender.findMany({
		where: { mailboxId },
		orderBy: { createdAt: "desc" },
	});
}

export async function blockSender(mailboxId: string, email: string) {
	return db.blockedSender.upsert({
		where: { mailboxId_email: { mailboxId, email } },
		create: { mailboxId, email },
		update: {},
	});
}

export async function unblockSender(mailboxId: string, email: string) {
	const { count } = await db.blockedSender.deleteMany({
		where: { mailboxId, email },
	});
	return count > 0;
}

// ── AI summaries ────────────────────────────────────────────────────────────

export async function getEmailsForSummary(mailboxId: string, ids: string[]) {
	return db.email.findMany({
		where: { mailboxId, id: { in: ids } },
		select: {
			id: true,
			from: true,
			subject: true,
			bodyText: true,
			bodyHtml: true,
			snippet: true,
			aiSummary: true,
			aiSummaryStatus: true,
		},
	});
}

export async function saveEmailSummary(
	mailboxId: string,
	id: string,
	result: {
		summary: string | null;
		status: "done" | "failed";
		error?: string;
	},
) {
	await db.email.updateMany({
		where: { id, mailboxId },
		data: {
			aiSummary: result.summary,
			aiSummaryStatus: result.status,
			aiSummaryError: result.error ?? null,
			aiSummarizedAt: new Date(),
		},
	});
}

export async function logAiProcessing(entry: {
	mailboxId: string;
	emailId?: string;
	type: "summary" | "smart_reply";
	status: "success" | "error";
	error?: string;
}) {
	try {
		await db.aiProcessingLog.create({
			data: { ...entry, error: entry.error?.slice(0, 1000) },
		});
	} catch {
		// Logging must never break the request it describes.
	}
}
