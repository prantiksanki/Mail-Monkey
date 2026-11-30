import {
	assignEmailsToDirectory,
	type DirectoryAssignment,
	type DirectoryOrganizationInput,
	type DirectorySenderInput,
	findUnindexedEmails,
	upsertEmailOrganizations,
	upsertEmailSenders,
} from "@repo/database";
import { logger } from "@repo/logs";
import {
	firstRecipient,
	type Identity,
	organizationKeyFor,
	organizationName,
	parseIdentity,
} from "./identity";

/** Emails indexed per pass; a pass runs before directory/conversation reads. */
const BATCH_SIZE = 500;
/** Upper bound per request so a first visit to a huge mailbox stays responsive. */
const MAX_BATCHES_PER_CALL = 6;

interface EmailRow {
	id: string;
	from: string;
	fromEmail: string;
	to: string;
}

interface Resolved {
	email: EmailRow;
	counterparty: Identity;
	isOutgoing: boolean;
}

/**
 * EmailDirectoryService: links stored emails to a normalized sender identity
 * and an organization. Received mail is keyed by its sender; mail the owner
 * sent is keyed by its first recipient so replies land in the same
 * conversation. Thread ids and bodies are never modified.
 */
export async function indexMailboxDirectory(mailbox: {
	id: string;
	email: string;
}): Promise<number> {
	const own = mailbox.email.trim().toLowerCase();
	let indexed = 0;
	for (let i = 0; i < MAX_BATCHES_PER_CALL; i++) {
		const rows = await findUnindexedEmails(mailbox.id, BATCH_SIZE);
		if (rows.length === 0) {
			break;
		}
		await indexBatch(mailbox.id, own, rows);
		indexed += rows.length;
		if (rows.length < BATCH_SIZE) {
			break;
		}
	}
	return indexed;
}

/** Best-effort wrapper: directory reads still work if indexing hiccups. */
export async function ensureDirectoryIndexed(mailbox: {
	id: string;
	email: string;
}) {
	try {
		await indexMailboxDirectory(mailbox);
	} catch (error) {
		logger.error("[email-directory] indexing failed", {
			mailboxId: mailbox.id,
			error: error instanceof Error ? error.message : String(error),
		});
	}
}

async function indexBatch(mailboxId: string, own: string, rows: EmailRow[]) {
	const resolved: Resolved[] = rows.map((email) => {
		const sender = parseIdentity(email.from, email.fromEmail);
		const isOutgoing = !!own && sender.normalizedEmail === own;
		return {
			email,
			isOutgoing,
			counterparty: isOutgoing ? firstRecipient(email.to) : sender,
		};
	});

	// Organizations, named from every display name seen for them in the batch.
	const orgInputs = new Map<string, DirectoryOrganizationInput>();
	const namesByOrg = new Map<string, Array<string | null>>();
	for (const r of resolved) {
		const org = organizationKeyFor(r.counterparty);
		const names = namesByOrg.get(org.key) ?? [];
		names.push(r.counterparty.displayName);
		namesByOrg.set(org.key, names);
		if (!orgInputs.has(org.key)) {
			orgInputs.set(org.key, {
				key: org.key,
				kind: org.kind,
				domain: org.domain,
				name: "",
			});
		}
	}
	for (const [key, input] of orgInputs) {
		const sample = resolved.find(
			(r) => organizationKeyFor(r.counterparty).key === key,
		);
		input.name = organizationName(
			{
				key,
				kind: input.kind as "organization" | "person",
				domain: input.domain,
			},
			namesByOrg.get(key) ?? [],
			sample?.counterparty.normalizedEmail,
		);
	}
	const orgIds = await upsertEmailOrganizations(mailboxId, [
		...orgInputs.values(),
	]);

	// Unique senders.
	const senderInputs = new Map<string, DirectorySenderInput>();
	for (const r of resolved) {
		const email = r.counterparty.normalizedEmail;
		const orgId = orgIds.get(organizationKeyFor(r.counterparty).key);
		if (!email || !orgId) {
			continue;
		}
		const existing = senderInputs.get(email);
		if (!existing) {
			senderInputs.set(email, {
				normalizedEmail: email,
				displayName: r.counterparty.displayName,
				domain: r.counterparty.domain,
				organizationId: orgId,
			});
		} else if (!existing.displayName && r.counterparty.displayName) {
			existing.displayName = r.counterparty.displayName;
		}
	}
	const senderIds = await upsertEmailSenders(mailboxId, [
		...senderInputs.values(),
	]);

	// Assign emails, grouped so one UPDATE covers many rows.
	const groups = new Map<string, DirectoryAssignment>();
	for (const r of resolved) {
		const organizationId =
			orgIds.get(organizationKeyFor(r.counterparty).key) ?? null;
		const senderIdentityId =
			senderIds.get(r.counterparty.normalizedEmail) ?? null;
		const key = `${senderIdentityId}|${organizationId}|${r.isOutgoing}`;
		const group = groups.get(key) ?? {
			emailIds: [],
			senderIdentityId,
			organizationId,
			isOutgoing: r.isOutgoing,
		};
		group.emailIds.push(r.email.id);
		groups.set(key, group);
	}
	await assignEmailsToDirectory(mailboxId, [...groups.values()]);
}
