"use client";

import { cn } from "@repo/ui";
import { AiRimStyles } from "@repo/ui/components/ai-mode-button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@repo/ui/components/dialog";
import { Skeleton } from "@repo/ui/components/skeleton";
import { fitEmailFrame } from "@saas/mailboxes/lib/email-frame";
import { buildEmailSrcDoc } from "@saas/mailboxes/lib/email-html";
import {
	useDownloadAttachmentMutation,
	usePaymentCardQuery,
} from "@saas/payment-tracking/lib/payment-tracking-api";
import {
	ArrowUpRightIcon,
	CalendarClockIcon,
	DownloadIcon,
	InboxIcon,
	MailIcon,
	PaperclipIcon,
	UserIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef } from "react";

import { formatMoney, STATUS_STYLE } from "./payment-style";

function formatFileSize(bytes: number): string {
	if (bytes < 1024) {
		return `${bytes} B`;
	}
	if (bytes < 1024 * 1024) {
		return `${(bytes / 1024).toFixed(0)} KB`;
	}
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(iso: string): string {
	return new Date(iso).toLocaleString(undefined, {
		weekday: "short",
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	});
}

/** `Name <address>` headers show the name once and the address once. */
function senderName(from: string, email: string): string {
	const name = from
		.replace(/<[^>]*>/g, "")
		.replace(/"/g, "")
		.trim();
	return name || email;
}

function Detail({
	icon: Icon,
	label,
	value,
}: {
	icon: typeof MailIcon;
	label: string;
	value: string;
}) {
	return (
		<div className="flex min-w-0 items-center gap-3 rounded-2xl bg-muted/50 px-4 py-3">
			<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-foreground/70 shadow-sm">
				<Icon className="size-4" />
			</span>
			<div className="min-w-0">
				<dt className="text-[11px] text-muted-foreground">{label}</dt>
				<dd className="truncate font-medium text-[13px]" title={value}>
					{value}
				</dd>
			</div>
		</div>
	);
}

export function PaymentDetailDialog({
	cardId,
	onOpenChange,
}: {
	cardId: string | null;
	onOpenChange: (open: boolean) => void;
}) {
	const { data, isLoading } = usePaymentCardQuery(cardId);
	const iframeRef = useRef<HTMLIFrameElement>(null);
	const downloadMutation = useDownloadAttachmentMutation();
	const router = useRouter();

	const openInMail = () => {
		if (!data) {
			return;
		}
		onOpenChange(false);
		router.push(
			`/app/mailboxes?folder=inbox&message=${encodeURIComponent(data.emailId)}`,
		);
	};

	const srcDoc = useMemo(
		() => (data?.bodyHtml ? buildEmailSrcDoc(data.bodyHtml) : ""),
		[data?.bodyHtml],
	);

	// Size the frame to the email, again once its images have arrived.
	const fitFrame = () => {
		const frame = iframeRef.current;
		if (!frame) {
			return;
		}
		fitEmailFrame(frame);
		for (const image of Array.from(frame.contentDocument?.images ?? [])) {
			if (!image.complete) {
				image.addEventListener("load", () => fitEmailFrame(frame), {
					once: true,
				});
			}
		}
	};

	const status = data ? STATUS_STYLE[data.kanbanStatus] : null;
	const sender = data ? senderName(data.from, data.fromEmail) : "";

	return (
		<Dialog open={!!cardId} onOpenChange={onOpenChange}>
			<DialogContent className="ai-mode-rim max-w-3xl gap-0 rounded-[28px] border-0 p-[1.5px] shadow-[0_50px_90px_-40px_rgba(15,12,40,0.55)]">
				<AiRimStyles />
				<div className="flex max-h-[88vh] min-w-0 flex-col overflow-hidden rounded-[26.5px] bg-card">
					{isLoading || !data || !status ? (
						<div className="space-y-3 p-8">
							<DialogTitle className="sr-only">
								Loading payment email
							</DialogTitle>
							<DialogDescription className="sr-only">
								Details are being loaded.
							</DialogDescription>
							<Skeleton className="h-8 w-2/3 rounded-full" />
							<Skeleton className="h-16 w-full rounded-2xl" />
							<Skeleton className="h-72 w-full rounded-2xl" />
						</div>
					) : (
						<>
							<div className="min-h-0 flex-1 overflow-y-auto">
								<header className="flex items-start gap-4 px-7 pt-7 pr-14">
									<span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2a2438] to-[#0f0b1a] font-semibold text-lg text-white uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_14px_24px_-14px_rgba(20,10,50,0.7)]">
										{sender.charAt(0)}
									</span>
									<div className="min-w-0 flex-1">
										<DialogTitle className="font-semibold text-xl leading-snug tracking-[-0.02em]">
											{data.subject}
										</DialogTitle>
										<DialogDescription className="mt-1 break-all text-muted-foreground text-sm">
											<span className="font-medium text-foreground">
												{sender}
											</span>{" "}
											· {data.fromEmail}
										</DialogDescription>
									</div>
								</header>

								<div className="flex flex-wrap items-end justify-between gap-3 px-7 pt-5">
									{data.amount === null ? (
										<span />
									) : (
										<p className="font-semibold text-[34px] leading-none tracking-[-0.035em]">
											{formatMoney(
												data.amount,
												data.currency,
											)}
										</p>
									)}
									<div className="flex flex-wrap items-center gap-2">
										{data.merchant && (
											<span className="rounded-full bg-primary-soft px-3 py-1 font-medium text-primary-deep text-xs">
												{data.merchant}
											</span>
										)}
										<span
											className={cn(
												"flex items-center gap-1.5 rounded-full px-3 py-1 font-medium text-xs",
												status.tag,
											)}
										>
											<span
												className={cn(
													"size-1.5 rounded-full",
													status.dot,
												)}
											/>
											{status.label}
										</span>
									</div>
								</div>

								<dl className="grid gap-3 px-7 pt-5 sm:grid-cols-2">
									<Detail
										icon={UserIcon}
										label="To"
										value={data.to}
									/>
									<Detail
										icon={MailIcon}
										label="Received"
										value={formatDateTime(data.receivedAt)}
									/>
									{data.dueDate && (
										<Detail
											icon={CalendarClockIcon}
											label="Due"
											value={formatDateTime(data.dueDate)}
										/>
									)}
									<Detail
										icon={InboxIcon}
										label="Source"
										value={`${data.provider === "GOOGLE" ? "Gmail" : "Outlook"} · ${data.mailboxEmail}`}
									/>
								</dl>

								{data.attachments.length > 0 && (
									<div className="space-y-2 px-7 pt-5">
										<p className="font-medium text-muted-foreground text-xs">
											Attachments (
											{data.attachments.length})
										</p>
										{data.attachments.map((attachment) => (
											<div
												key={attachment.attachmentId}
												className="flex items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3"
											>
												<div className="flex min-w-0 items-center gap-3">
													<span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
														<PaperclipIcon className="size-4" />
													</span>
													<div className="min-w-0">
														<p className="truncate font-medium text-sm">
															{
																attachment.filename
															}
														</p>
														<p className="text-muted-foreground text-xs">
															{formatFileSize(
																attachment.size,
															)}
														</p>
													</div>
												</div>
												<button
													type="button"
													disabled={
														downloadMutation.isPending
													}
													onClick={() =>
														downloadMutation.mutate(
															{
																cardId: data.id,
																attachmentId:
																	attachment.attachmentId,
																filename:
																	attachment.filename,
																mimeType:
																	attachment.mimeType,
															},
														)
													}
													className="flex h-9 shrink-0 items-center gap-2 rounded-full border border-border px-4 font-medium text-xs hover:bg-muted disabled:opacity-60"
												>
													<DownloadIcon className="size-3.5" />
													Download
												</button>
											</div>
										))}
									</div>
								)}

								<div className="p-7 pt-5">
									<div className="overflow-hidden rounded-2xl border border-border bg-white shadow-[0_24px_40px_-34px_rgba(20,20,50,0.45)]">
										{data.bodyHtml ? (
											<iframe
												ref={iframeRef}
												srcDoc={srcDoc}
												onLoad={fitFrame}
												title="Email content"
												sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation"
												referrerPolicy="no-referrer"
												className="block min-h-[80px] w-full border-0"
											/>
										) : data.bodyText ? (
											<pre className="whitespace-pre-wrap p-5 font-sans text-neutral-900 text-sm leading-relaxed">
												{data.bodyText}
											</pre>
										) : (
											<p className="p-5 text-neutral-500 text-sm italic">
												(No readable content — this
												email may contain only
												attachments.)
											</p>
										)}
									</div>
								</div>
							</div>

							<footer className="flex shrink-0 justify-end border-border border-t px-7 py-4">
								<button
									type="button"
									onClick={openInMail}
									className="flex h-11 items-center gap-2 rounded-full bg-gradient-to-b from-[#2a2c3a] to-[#0e0f17] px-6 font-medium text-sm text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_16px_28px_-16px_rgba(10,10,30,0.8)] transition-transform hover:-translate-y-px"
								>
									Go to email
									<ArrowUpRightIcon className="size-4" />
								</button>
							</footer>
						</>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
