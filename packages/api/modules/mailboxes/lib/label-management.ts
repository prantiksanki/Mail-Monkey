import {
	countEmailsByLabel,
	getRulesByMailboxId,
	removeLabelFromMailboxEmails,
	updateRule,
} from "@repo/database";
import { logger } from "@repo/logs";
import {
	describeLabelDeletion,
	type LabelDeletionPlan,
	planRuleChangesForLabelDeletion,
} from "./label-deletion";
import { resolveLabelNameToId } from "./label-resolver";
import { getMailProvider } from "./mail-provider";
import { deleteRuleForMailbox } from "./rule-management";
import { invalidateRuleSuggestionsCache } from "./rule-suggestions";
import { getUserLabelsWithCounts } from "./user-labels";

type LabelMailbox = { id: string; accountId: string; provider: string };

/** Values emails may store for a label: its name and, on Gmail, its opaque id. */
async function labelMatchValues(mailbox: LabelMailbox, label: string) {
	const values = [label];
	if (mailbox.provider === "GOOGLE") {
		const id = await resolveLabelNameToId(mailbox.accountId, label);
		if (id) {
			values.push(id);
		}
	}
	return values;
}

/**
 * Find the label the user means, ignoring case. Returns the exact stored name,
 * or the closest names to suggest when there is no match.
 */
export async function findUserLabel(
	mailbox: LabelMailbox,
	wanted: string,
): Promise<{ name: string } | { suggestions: string[] }> {
	const labels = await getUserLabelsWithCounts(mailbox);
	const key = wanted.trim().toLowerCase();
	const exact = labels.find((l) => l.name.toLowerCase() === key);
	if (exact) {
		return { name: exact.name };
	}
	const near = labels
		.filter(
			(l) =>
				l.name.toLowerCase().includes(key) ||
				key.includes(l.name.toLowerCase()),
		)
		.map((l) => l.name);
	return { suggestions: near.length ? near : labels.map((l) => l.name) };
}

/** What deleting `label` would touch, for the confirmation message. */
export async function previewLabelDeletion(
	mailbox: LabelMailbox,
	label: string,
): Promise<{ plan: LabelDeletionPlan; emailCount: number; text: string }> {
	const [rules, values] = await Promise.all([
		getRulesByMailboxId({ mailboxId: mailbox.id }),
		labelMatchValues(mailbox, label),
	]);
	const plan = planRuleChangesForLabelDeletion(rules, label);
	const emailCount = await countEmailsByLabel(mailbox.id, values);
	return {
		plan,
		emailCount,
		text: describeLabelDeletion({ label, emailCount, plan }),
	};
}

/**
 * Delete a label for real: stop the rules that apply it, remove it from the
 * mail provider and from the local copy of every email. The emails themselves
 * are never deleted.
 */
export async function deleteLabelForMailbox(
	userId: string,
	mailbox: LabelMailbox,
	label: string,
): Promise<{
	emailsUnlabelled: number;
	rulesDeleted: number;
	rulesEdited: number;
}> {
	if (mailbox.provider === "IMAP") {
		// On IMAP a label is a real folder; deleting it would delete the mail in it.
		throw new Error(
			"Deleting labels isn't supported for IMAP mailboxes, because a label there is a real folder.",
		);
	}

	const values = await labelMatchValues(mailbox, label);
	const { plan } = await previewLabelDeletion(mailbox, label);

	for (const rule of plan.rulesToDelete) {
		await deleteRuleForMailbox(userId, mailbox.id, rule.id);
	}
	for (const rule of plan.rulesToEdit) {
		await updateRule({ id: rule.id, actions: rule.remaining as object[] });
	}
	invalidateRuleSuggestionsCache(mailbox.id);

	try {
		await getMailProvider(
			mailbox.provider as Parameters<typeof getMailProvider>[0],
		).deleteLabel(mailbox.accountId, label);
	} catch (error) {
		// The label may already be gone from the provider; the local cleanup
		// below still makes the sidebar and counts correct.
		logger.warn("[label-management] provider label delete failed", {
			label,
			error: error instanceof Error ? error.message : String(error),
		});
	}

	const emailsUnlabelled = await removeLabelFromMailboxEmails(
		mailbox.id,
		values,
	);

	return {
		emailsUnlabelled,
		rulesDeleted: plan.rulesToDelete.length,
		rulesEdited: plan.rulesToEdit.length,
	};
}
