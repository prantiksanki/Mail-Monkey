"use client";

import { config as authConfig } from "@repo/auth/config";
import type { MailboxType } from "@repo/database/prisma/zod";
import { canConnectMailbox } from "@repo/payments/lib/plan-limits";
import {
	Accordion,
	AccordionContent,
	AccordionItem,
	AccordionTrigger,
} from "@repo/ui/components/accordion";
import { ArrowFillButton } from "@repo/ui/components/arrow-fill-button";
import { Button } from "@repo/ui/components/button";
import { linkSocial } from "@saas/auth/lib/link-social";
import { DisconnectMailboxDialog } from "@saas/mailboxes/components/DisconnectMailboxDialog";
import { useMailboxesQuery } from "@saas/mailboxes/lib/api";
import { usePurchases } from "@saas/payments/hooks/purchases";
import { CheckIcon, StarIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useFormatter } from "next-intl";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { config } from "@/config";
import { IntegrationsHero } from "./IntegrationsHero";
import {
	CALENDAR_FEATURES,
	IntegrationPanel,
	IntegrationSection,
	SOFT_BUTTON,
} from "./IntegrationUi";
import { TelegramConnectBlock } from "./TelegramConnectBlock";
import { WhatsAppConnectBlock } from "./WhatsAppConnectBlock";

type ProviderKey = "GOOGLE" | "OUTLOOK";

const PROVIDER_META: Record<
	ProviderKey,
	{
		name: string;
		logo: string;
		description: string;
		oauthProvider: "google" | "microsoft";
	}
> = {
	GOOGLE: {
		name: "Gmail",
		logo: "/images/gmail-logo.png",
		description:
			"Connect email to get high-quality draft replies in your tone and a categorized inbox.",
		oauthProvider: "google",
	},
	OUTLOOK: {
		name: "Outlook",
		logo: "/images/outlook-logo.png",
		description:
			"Connect Outlook to get high-quality draft replies in your tone and a categorized inbox.",
		oauthProvider: "microsoft",
	},
};

export function IntegrationsSettings() {
	const { data: mailboxes = [] } = useMailboxesQuery();
	const { activePlan } = usePurchases();
	const format = useFormatter();

	const canAddMore = activePlan
		? canConnectMailbox(activePlan.id, mailboxes.length)
		: false;

	const [connecting, setConnecting] = useState<ProviderKey | null>(null);
	const [disconnecting, setDisconnecting] = useState<{
		id: string;
		email: string;
	} | null>(null);

	const handleConnect = (provider: ProviderKey) => {
		setConnecting(provider);
		const { oauthProvider } = PROVIDER_META[provider];
		// The confirmed `gmail_connect` / `outlook_connect` conversion is fired
		// server-side after the OAuth callback links the account
		// (packages/auth/lib/analytics-events.ts).
		const callbackURL = new URL(
			authConfig.mailboxes.defaultCallbackPath,
			window.location.origin,
		).toString();
		linkSocial({ provider: oauthProvider, callbackURL });
	};

	return (
		<div className="flex flex-col gap-10">
			<IntegrationsHero mailboxCount={mailboxes.length} />

			<IntegrationSection
				title="Email"
				description="Connect email to get high-quality draft replies in your tone and a categorized inbox."
			>
				<div className="grid gap-4 md:grid-cols-2">
					{(Object.keys(PROVIDER_META) as ProviderKey[]).map(
						(provider) => {
							const meta = PROVIDER_META[provider];
							const connectedMailboxes = mailboxes.filter(
								(mailbox) => mailbox.provider === provider,
							);
							const isConnected = connectedMailboxes.length > 0;

							return (
								<IntegrationPanel
									key={provider}
									logo={meta.logo}
									name={meta.name}
									tone={isConnected ? "on" : "off"}
									status={
										isConnected
											? `${connectedMailboxes.length} account${connectedMailboxes.length > 1 ? "s" : ""} connected`
											: "Not connected"
									}
									description={
										isConnected
											? undefined
											: meta.description
									}
									footer={
										<ArrowFillButton
											type="button"
											disabled={!canAddMore}
											loading={connecting === provider}
											onClick={() =>
												handleConnect(provider)
											}
										>
											{isConnected
												? "Connect another"
												: "Connect"}
										</ArrowFillButton>
									}
								>
									{connectedMailboxes.map(
										(mailbox: MailboxType) => (
											<div
												key={mailbox.id}
												className="mt-2 flex items-center justify-between gap-3 rounded-2xl bg-muted/60 px-3 py-2.5"
											>
												<div className="flex min-w-0 items-center gap-2.5">
													<span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success">
														<CheckIcon className="size-3.5 text-success-foreground" />
													</span>
													<div className="min-w-0">
														<p className="truncate font-medium text-foreground text-sm">
															{mailbox.email}
														</p>
														<p className="text-muted-foreground text-xs">
															Connected{" "}
															{format.dateTime(
																new Date(
																	mailbox.createdAt,
																),
																{
																	dateStyle:
																		"medium",
																},
															)}
														</p>
													</div>
												</div>
												<button
													type="button"
													aria-label={`Disconnect ${mailbox.email}`}
													className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-destructive"
													onClick={() =>
														setDisconnecting({
															id: mailbox.id,
															email: mailbox.email,
														})
													}
												>
													<Trash2Icon className="size-4" />
												</button>
											</div>
										),
									)}
								</IntegrationPanel>
							);
						},
					)}
				</div>

				{!canAddMore && (
					<div className="mt-4 flex items-center gap-2 rounded-2xl border border-warning/30 bg-warning-soft px-4 py-3 text-foreground text-sm">
						<StarIcon className="size-4 shrink-0 text-warning" />
						<span>
							Want more accounts?{" "}
							<Link
								href="/app/settings/billing"
								className="font-medium underline underline-offset-2"
							>
								Upgrade to Pro
							</Link>
						</span>
					</div>
				)}

				{disconnecting && (
					<DisconnectMailboxDialog
						open={!!disconnecting}
						onOpenChange={(open) => {
							if (!open) {
								setDisconnecting(null);
							}
						}}
						mailboxId={disconnecting.id}
						mailboxEmail={disconnecting.email}
					/>
				)}
			</IntegrationSection>

			<MessagingIntegrations />
			<CalendarIntegrations />
			<AiConnectorsIntegrations />
			<IntegrationsFaq />
		</div>
	);
}

// Telegram and WhatsApp bring their own connect and QR flows; Slack is not
// available yet.
function MessagingIntegrations() {
	return (
		<IntegrationSection
			title="Messaging"
			description="Get inbox activity and briefings delivered to your favorite chat apps."
		>
			<div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
				<TelegramConnectBlock />
				<WhatsAppConnectBlock />
				<IntegrationPanel
					logo="/images/slack-logo.svg"
					name="Slack"
					tone="soon"
					status="Coming soon"
					description="Send inbox alerts and daily summaries to a Slack channel."
					footer={
						<ArrowFillButton type="button" disabled>
							Connect
						</ArrowFillButton>
					}
				/>
			</div>
		</IntegrationSection>
	);
}

/**
 * Card for a user-managed OAuth meeting provider (Zoom, Zoho Meeting): connect
 * kicks off Better Auth's genericOAuth link flow (redirects to the provider and
 * back to this page), status is read from `/api/<providerId>/status`, and
 * disconnect removes the stored OAuth account.
 *
 * `configured` is false when the environment has no creds for the provider, in
 * which case the OAuth provider isn't registered at all and Connect stays
 * disabled rather than failing on redirect.
 */
function MeetingProviderCard({
	providerId,
	name,
	logo,
	description,
}: {
	providerId: "zoom" | "zoho";
	name: string;
	logo: string;
	description: string;
}) {
	const [status, setStatus] = useState<{
		connected: boolean;
		configured: boolean;
	} | null>(null);
	const [busy, setBusy] = useState(false);

	const connected = status?.connected ?? false;
	const configured = status?.configured ?? false;

	useEffect(() => {
		fetch(`/api/${providerId}/status`)
			.then((res) => (res.ok ? res.json() : null))
			.then(
				(data: { connected: boolean; configured: boolean } | null) => {
					setStatus(data ?? { connected: false, configured: false });
				},
			)
			.catch(() => setStatus({ connected: false, configured: false }));
	}, [providerId]);

	const connect = async () => {
		setBusy(true);
		try {
			const callbackURL = new URL(
				"/app/settings/integrations",
				window.location.origin,
			).toString();
			// The confirmed `zoom_connect` / `zoho_connect` conversion is fired
			// server-side after the OAuth callback links the account
			// (packages/auth/lib/analytics-events.ts).
			// better-auth 1.7 rewrote generic-oauth as a first-class social
			// provider (PR #9069): `oauth2.link({ providerId })` is replaced
			// by the same `linkSocial({ provider })` used above for Google.
			await linkSocial({ provider: providerId, callbackURL });
			// On success the browser redirects to the provider; if it returns here
			// (e.g. an error), drop the busy state so the button is usable again.
			setBusy(false);
		} catch {
			toast.error(`Could not start ${name} connection`);
			setBusy(false);
		}
	};

	const disconnect = async () => {
		setBusy(true);
		try {
			const res = await fetch(`/api/${providerId}/disconnect`, {
				method: "POST",
			});
			if (!res.ok) {
				throw new Error(`Failed to disconnect ${name}`);
			}
			setStatus((s) =>
				s
					? { ...s, connected: false }
					: { connected: false, configured: true },
			);
			toast.success(`${name} disconnected`);
		} catch {
			toast.error(`Could not disconnect ${name}`);
		} finally {
			setBusy(false);
		}
	};

	return (
		<IntegrationPanel
			logo={logo}
			name={name}
			tone={connected ? "on" : "off"}
			status={
				status === null
					? "Checking..."
					: !configured
						? "Not available yet"
						: connected
							? "Connected"
							: "Not connected"
			}
			description={description}
			footer={
				connected ? (
					<Button
						type="button"
						variant="ghost"
						className={SOFT_BUTTON}
						loading={busy}
						onClick={disconnect}
					>
						Disconnect
					</Button>
				) : (
					<ArrowFillButton
						type="button"
						loading={busy}
						disabled={!configured}
						onClick={connect}
					>
						Connect
					</ArrowFillButton>
				)
			}
		/>
	);
}

function CalendarIntegrations() {
	const { data: mailboxes = [] } = useMailboxesQuery();
	const hasGoogle = mailboxes.some(
		(mailbox) => mailbox.provider === "GOOGLE",
	);
	const [reconnecting, setReconnecting] = useState(false);

	// Google Meet reuses the connected Google account's Calendar. To create Meet
	// links the account needs the calendar-write scope, so "Enable" re-runs the
	// Google OAuth link to grant it.
	const enableGoogleMeet = () => {
		setReconnecting(true);
		const callbackURL = new URL(
			authConfig.mailboxes.defaultCallbackPath,
			window.location.origin,
		).toString();
		linkSocial({ provider: "google", callbackURL });
	};

	return (
		<IntegrationSection
			title="Calendar and meetings"
			description="Connect a calendar to automatically detect meeting invites and scheduling emails."
		>
			<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
				<IntegrationPanel
					logo="/images/googlemeet-logo.svg"
					name="Google Meet"
					tone={hasGoogle ? "on" : "off"}
					status={
						hasGoogle
							? "Connected via Gmail"
							: "Connect Gmail first"
					}
					description={
						hasGoogle
							? "AI can create Google Meet links from your inbox. Reconnect to grant calendar access."
							: "Connect a Gmail account above to enable Google Meet."
					}
					footer={
						<ArrowFillButton
							type="button"
							disabled={!hasGoogle}
							loading={reconnecting}
							onClick={enableGoogleMeet}
						>
							{hasGoogle ? "Reconnect" : "Connect"}
						</ArrowFillButton>
					}
				/>
				<MeetingProviderCard
					providerId="zoom"
					name="Zoom"
					logo="/images/zoom-mark.svg"
					description="Create Zoom meeting links from your inbox when drafting replies."
				/>
				<MeetingProviderCard
					providerId="zoho"
					name="Zoho Meeting"
					logo="/images/zoho-logo.svg"
					description="Create Zoho Meeting links from your inbox when drafting replies."
				/>
				<IntegrationPanel
					logo="/images/outlook-logo.png"
					name="Outlook Calendar"
					features={CALENDAR_FEATURES}
					tone="soon"
					status="Coming soon"
					description="Detect invites and scheduling emails from your Outlook calendar."
					footer={
						<ArrowFillButton type="button" disabled>
							Connect
						</ArrowFillButton>
					}
				/>
			</div>
		</IntegrationSection>
	);
}

// Not a connect/disconnect flow like the cards above — MCP access is granted
// per AI client (Claude, ChatGPT, etc.) through that client's own connector
// UI, not from here. This card just points people at the setup guide.
function AiConnectorsIntegrations() {
	return (
		<IntegrationSection
			title="AI assistants"
			description="Let Claude, ChatGPT, and other MCP-compatible AI clients read and act on your mailbox, with scopes you approve."
		>
			<div className="grid gap-4">
				<IntegrationPanel
					logo="/images/Claude_AI_symbol.svg"
					name="MCP connector"
					tone="on"
					status="New"
					description="Connect an AI client to Mail Monkey and grant only the permissions you choose."
					footer={
						config.docsLink ? (
							<ArrowFillButton
								href={`${config.docsLink}/mcp`}
								target="_blank"
							>
								Setup guide
							</ArrowFillButton>
						) : undefined
					}
				/>
			</div>
		</IntegrationSection>
	);
}

interface FaqItem {
	question: string;
	answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
	{
		question: "Which email providers can I connect?",
		answer: "Gmail and Outlook are both supported. You can connect multiple accounts across either provider and manage them all from this page.",
	},
	{
		question: "How many mailboxes can I connect on the free plan?",
		answer: "The free plan supports one connected mailbox. Upgrading to Pro lets you connect more accounts.",
	},
	{
		question: "Which meeting providers can I use?",
		answer: "Google Meet, Zoom, and Zoho Meeting can all create meeting links while you draft a reply. Google Meet uses your connected Gmail account, while Zoom and Zoho Meeting are connected separately from the Calendar section above. Slack and the Outlook calendar are still coming soon.",
	},
	{
		question: "What happens if I disconnect a mailbox?",
		answer: "Disconnecting stops all rule processing for that account. Your rules and history are kept in case you reconnect the same mailbox later.",
	},
];

function IntegrationsFaq() {
	return (
		<IntegrationSection
			title="FAQ"
			description="Common questions about connecting accounts and integrations."
		>
			<div className="rounded-3xl border border-border bg-card px-5">
				<Accordion type="single" collapsible className="w-full">
					{FAQ_ITEMS.map((item) => (
						<AccordionItem
							key={item.question}
							value={item.question}
						>
							<AccordionTrigger>{item.question}</AccordionTrigger>
							<AccordionContent className="text-foreground">
								{item.answer}
							</AccordionContent>
						</AccordionItem>
					))}
				</Accordion>
			</div>
		</IntegrationSection>
	);
}
