"use client";

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@repo/ui/components/dialog";
import { Skeleton } from "@repo/ui/components/skeleton";
import { buildEmailSrcDoc } from "@saas/mailboxes/lib/email-html";
import { useInboxMessageQuery } from "@saas/mailboxes/lib/inbox-api";
import { useMemo } from "react";

/**
 * The complete original email, untouched by summarization. HTML renders in
 * the same locked-down sandboxed iframe the classic inbox uses.
 */
export function OriginalEmailDialog({
	mailboxId,
	messageId,
	onClose,
}: {
	mailboxId: string | null;
	messageId: string | null;
	onClose: () => void;
}) {
	const { data, isLoading, isError } = useInboxMessageQuery(
		mailboxId,
		messageId,
	);
	const srcDoc = useMemo(
		() => (data?.bodyHtml ? buildEmailSrcDoc(data.bodyHtml) : ""),
		[data?.bodyHtml],
	);

	return (
		<Dialog open={!!messageId} onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="flex max-h-[90vh] max-w-3xl flex-col gap-3 overflow-hidden">
				<DialogHeader>
					<DialogTitle className="pr-6">
						{isLoading
							? "Loading email…"
							: data?.subject || "(no subject)"}
					</DialogTitle>
					<DialogDescription asChild>
						<div className="space-y-0.5 text-sm">
							{data && (
								<>
									<p>
										<span className="text-muted-foreground">
											From:{" "}
										</span>
										{data.from}
										{data.fromEmail &&
										!data.from.includes(data.fromEmail)
											? ` <${data.fromEmail}>`
											: ""}
									</p>
									<p>
										<span className="text-muted-foreground">
											To:{" "}
										</span>
										{data.to}
									</p>
									<p>
										<span className="text-muted-foreground">
											Date:{" "}
										</span>
										{new Date(data.date).toLocaleString()}
									</p>
								</>
							)}
						</div>
					</DialogDescription>
				</DialogHeader>
				<div className="min-h-[300px] flex-1 overflow-auto rounded-lg border bg-white">
					{isLoading ? (
						<div className="space-y-3 p-4">
							<Skeleton className="h-4 w-2/3" />
							<Skeleton className="h-4 w-full" />
							<Skeleton className="h-4 w-5/6" />
						</div>
					) : isError || !data ? (
						<p className="p-6 text-muted-foreground text-sm">
							This email couldn't be loaded.
						</p>
					) : data.bodyHtml ? (
						<iframe
							srcDoc={srcDoc}
							title="Original email"
							sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
							referrerPolicy="no-referrer"
							className="h-[60vh] w-full"
						/>
					) : (
						<pre className="whitespace-pre-wrap p-4 font-sans text-black text-sm">
							{data.bodyText || "(empty email)"}
						</pre>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
