"use client";

import { Button } from "@repo/ui/components/button";
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
} from "@repo/ui/components/sheet";
import { Skeleton } from "@repo/ui/components/skeleton";
import { buildEmailSrcDoc } from "@saas/mailboxes/lib/email-html";
import {
	DownloadIcon,
	ForwardIcon,
	PaperclipIcon,
	ReplyIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
	downloadAttachment,
	useMessageDetailsQuery,
} from "../lib/conversations-api";

/**
 * The complete original email — untouched by summarization — in a side
 * panel over the conversation, so the chat stays where it was. HTML renders
 * in the same locked-down sandboxed iframe the classic inbox uses.
 */
export function EmailDetailsSheet({
	mailboxId,
	messageId,
	onClose,
	onReply,
	onForward,
}: {
	mailboxId: string | null;
	messageId: string | null;
	onClose: () => void;
	/** Opens the inline reply composer for this email (never sends). */
	onReply?: (messageId: string) => void;
	onForward: (message: { id: string; subject: string }) => void;
}) {
	const { data, isLoading, isError } = useMessageDetailsQuery(
		mailboxId,
		messageId,
	);
	const [downloading, setDownloading] = useState<string | null>(null);
	const srcDoc = useMemo(
		() => (data?.bodyHtml ? buildEmailSrcDoc(data.bodyHtml) : ""),
		[data?.bodyHtml],
	);

	return (
		<Sheet open={!!messageId} onOpenChange={(open) => !open && onClose()}>
			<SheetContent className="flex w-full flex-col gap-3 overflow-hidden p-4 sm:max-w-2xl sm:p-6">
				<SheetHeader className="space-y-1 text-left">
					<SheetTitle className="pr-6 leading-snug">
						{isLoading
							? "Loading email…"
							: data?.subject || "(no subject)"}
					</SheetTitle>
					<SheetDescription asChild>
						<dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-sm">
							{data && (
								<>
									<dt className="text-muted-foreground">
										From
									</dt>
									<dd className="min-w-0 break-words">
										{data.from}
										{data.fromEmail &&
										!data.from.includes(data.fromEmail)
											? ` <${data.fromEmail}>`
											: ""}
									</dd>
									<dt className="text-muted-foreground">
										To
									</dt>
									<dd className="min-w-0 break-words">
										{data.to}
									</dd>
									{data.cc && (
										<>
											<dt className="text-muted-foreground">
												Cc
											</dt>
											<dd className="min-w-0 break-words">
												{data.cc}
											</dd>
										</>
									)}
									{data.bcc && (
										<>
											<dt className="text-muted-foreground">
												Bcc
											</dt>
											<dd className="min-w-0 break-words">
												{data.bcc}
											</dd>
										</>
									)}
									<dt className="text-muted-foreground">
										Date
									</dt>
									<dd>
										{new Date(data.date).toLocaleString()}
									</dd>
								</>
							)}
						</dl>
					</SheetDescription>
				</SheetHeader>

				{data && (
					<div className="flex flex-wrap gap-2">
						{onReply && !data.isOutgoing && (
							<Button
								size="sm"
								onClick={() => {
									onReply(data.id);
									onClose();
								}}
							>
								<ReplyIcon className="mr-1.5 size-4" />
								Reply
							</Button>
						)}
						<Button
							size="sm"
							variant="outline"
							onClick={() =>
								onForward({
									id: data.id,
									subject: data.subject,
								})
							}
						>
							<ForwardIcon className="mr-1.5 size-4" />
							Forward
						</Button>
					</div>
				)}

				{data && data.attachments.length > 0 && (
					<ul
						className="flex flex-wrap gap-2"
						aria-label="Attachments"
					>
						{data.attachments.map((a) => (
							<li key={a.attachmentId}>
								<Button
									variant="outline"
									size="sm"
									className="max-w-[16rem]"
									disabled={!data.canDownloadAttachments}
									loading={downloading === a.attachmentId}
									onClick={async () => {
										if (!mailboxId) {
											return;
										}
										setDownloading(a.attachmentId);
										try {
											await downloadAttachment(
												mailboxId,
												data.id,
												a,
											);
										} catch {
											toast.error(
												"Couldn't download the attachment",
											);
										} finally {
											setDownloading(null);
										}
									}}
								>
									<PaperclipIcon className="mr-1.5 size-3.5 shrink-0" />
									<span className="truncate">
										{a.filename}
									</span>
									<span className="ml-1.5 shrink-0 text-muted-foreground text-xs">
										{formatSize(a.size)}
									</span>
									<DownloadIcon className="ml-1.5 size-3.5 shrink-0" />
								</Button>
							</li>
						))}
					</ul>
				)}

				<div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-white">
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
							className="h-full min-h-[60vh] w-full"
						/>
					) : (
						<pre className="whitespace-pre-wrap p-4 font-sans text-black text-sm">
							{data.bodyText || "(empty email)"}
						</pre>
					)}
				</div>
			</SheetContent>
		</Sheet>
	);
}

function formatSize(bytes: number) {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	if (bytes < 1024 * 1024) {
		return `${Math.round(bytes / 1024)} KB`;
	}
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
