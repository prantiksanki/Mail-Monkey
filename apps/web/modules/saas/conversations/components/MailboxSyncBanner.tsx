"use client";

import {
	useSyncStatusQuery,
	useTriggerSyncMutation,
} from "@saas/mailboxes/lib/inbox-api";
import { Loader2Icon } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * Starts a mailbox's historical sync once (same as the classic inbox) and
 * shows its progress. `onProgress` runs whenever more mail has arrived.
 */
export function MailboxSyncBanner({
	mailboxId,
	onProgress,
}: {
	mailboxId: string | null;
	onProgress: () => void;
}) {
	const triggerSync = useTriggerSyncMutation(mailboxId);
	const { data: syncStatus } = useSyncStatusQuery(mailboxId);

	const triggeredFor = useRef<string | null>(null);
	useEffect(() => {
		if (
			mailboxId &&
			syncStatus &&
			!syncStatus.complete &&
			triggeredFor.current !== mailboxId
		) {
			triggeredFor.current = mailboxId;
			triggerSync.mutate();
		}
	}, [mailboxId, syncStatus, triggerSync]);

	const lastCount = useRef(0);
	useEffect(() => {
		if (!syncStatus || syncStatus.complete) {
			return;
		}
		if (syncStatus.syncedCount !== lastCount.current) {
			lastCount.current = syncStatus.syncedCount;
			onProgress();
		}
	}, [syncStatus, onProgress]);

	if (!syncStatus || syncStatus.complete) {
		return null;
	}
	return (
		<div className="flex items-center gap-2 rounded-xl border bg-muted/40 px-4 py-2.5 text-sm">
			<Loader2Icon className="size-4 animate-spin text-primary" />
			Syncing your mailbox… {syncStatus.syncedCount} emails so far.
		</div>
	);
}
