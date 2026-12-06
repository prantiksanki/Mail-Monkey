"use client";

import { ArrowFillButton } from "@repo/ui/components/arrow-fill-button";
import { Button } from "@repo/ui/components/button";
import { RefreshCwIcon, UnlinkIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { toast } from "sonner";

import { IntegrationPanel, SOFT_BUTTON } from "./IntegrationUi";

type WhatsAppStatus = {
	configured: boolean;
	connected: boolean;
	phone: string | null;
	profileName: string | null;
	updatedAt: string | null;
};

// The connect link (and its QR) is only valid for 15 minutes server-side; never
// keep it on screen longer than that.
const MAX_LINK_LIFETIME_MS = 15 * 60 * 1000;
// How often to check whether the pending QR has been scanned and sent.
const CONNECT_POLL_INTERVAL_MS = 4000;

export function WhatsAppConnectBlock() {
	const [status, setStatus] = useState<WhatsAppStatus | null>(null);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [connectUrl, setConnectUrl] = useState<string | null>(null);
	const [expiresAt, setExpiresAt] = useState<number | null>(null);
	// The connection's updatedAt when the link was generated, so polling can
	// tell a *new* link apart from an already-existing connection.
	const linkBaselineRef = useRef<string | null>(null);

	const fetchStatus = useCallback(async () => {
		const response = await fetch("/api/whatsapp/status");
		if (!response.ok) {
			throw new Error("Failed to load WhatsApp status");
		}
		return (await response.json()) as WhatsAppStatus;
	}, []);

	const loadStatus = useCallback(async () => {
		setLoading(true);
		try {
			setStatus(await fetchStatus());
		} catch {
			toast.error("Could not load WhatsApp status");
		} finally {
			setLoading(false);
		}
	}, [fetchStatus]);

	useEffect(() => {
		void loadStatus();
	}, [loadStatus]);

	const clearPendingLink = useCallback(() => {
		setConnectUrl(null);
		setExpiresAt(null);
		linkBaselineRef.current = null;
	}, []);

	const createLink = async () => {
		setBusy(true);
		clearPendingLink();
		try {
			linkBaselineRef.current = status?.updatedAt ?? null;
			const response = await fetch("/api/whatsapp/link", {
				method: "POST",
			});
			if (!response.ok) {
				throw new Error("Failed to create WhatsApp link");
			}
			const data = (await response.json()) as {
				url: string;
				expiresAt: string;
			};
			setConnectUrl(data.url);
			const expiry = data.expiresAt
				? new Date(data.expiresAt).getTime()
				: Date.now() + MAX_LINK_LIFETIME_MS;
			setExpiresAt(Math.min(expiry, Date.now() + MAX_LINK_LIFETIME_MS));
		} catch {
			toast.error("Could not create a WhatsApp link");
			clearPendingLink();
		} finally {
			setBusy(false);
		}
	};

	// While a QR is on screen, poll for the link landing and hide it the moment
	// the user sends the prepared message.
	useEffect(() => {
		if (!connectUrl) {
			return;
		}
		const interval = setInterval(async () => {
			let next: WhatsAppStatus;
			try {
				next = await fetchStatus();
			} catch {
				return;
			}
			setStatus(next);
			const baseline = linkBaselineRef.current;
			const isNewConnection =
				next.connected &&
				(baseline === null || next.updatedAt !== baseline);
			if (isNewConnection) {
				clearPendingLink();
				toast.success("WhatsApp connected");
			}
		}, CONNECT_POLL_INTERVAL_MS);
		return () => clearInterval(interval);
	}, [connectUrl, fetchStatus, clearPendingLink]);

	// Expire the QR so a stale link never lingers.
	useEffect(() => {
		if (!connectUrl || !expiresAt) {
			return;
		}
		const ms = expiresAt - Date.now();
		if (ms <= 0) {
			clearPendingLink();
			return;
		}
		const timeout = setTimeout(() => {
			clearPendingLink();
			toast.info("WhatsApp link expired — generate a new one.");
		}, ms);
		return () => clearTimeout(timeout);
	}, [connectUrl, expiresAt, clearPendingLink]);

	const disconnect = async () => {
		setBusy(true);
		try {
			const response = await fetch("/api/whatsapp/disconnect", {
				method: "POST",
			});
			if (!response.ok) {
				throw new Error("Failed to disconnect WhatsApp");
			}
			clearPendingLink();
			await loadStatus();
			toast.success("WhatsApp disconnected");
		} catch {
			toast.error("Could not disconnect WhatsApp");
		} finally {
			setBusy(false);
		}
	};

	const notConfigured = !loading && status?.configured === false;

	return (
		<IntegrationPanel
			logo="/images/whatsapp-logo.svg"
			name="WhatsApp assistant"
			tone={status?.connected ? "on" : "off"}
			status={
				loading
					? "Checking..."
					: notConfigured
						? "Not set up yet"
						: status?.connected
							? "Connected"
							: "Not connected"
			}
			description="Chat with your inbox assistant on WhatsApp. It asks you to confirm before sending, deleting or scheduling anything."
			footer={
				<>
					<ArrowFillButton
						type="button"
						onClick={createLink}
						loading={busy}
						disabled={loading || notConfigured}
					>
						{status?.connected ? "Reconnect" : "Connect"}
					</ArrowFillButton>
					<Button
						type="button"
						variant="ghost"
						className={SOFT_BUTTON}
						onClick={loadStatus}
						disabled={loading || busy}
					>
						<RefreshCwIcon className="size-4" />
						Refresh
					</Button>
					{status?.connected && (
						<Button
							type="button"
							variant="ghost"
							className={SOFT_BUTTON}
							onClick={disconnect}
							disabled={busy}
						>
							<UnlinkIcon className="size-4" />
							Disconnect
						</Button>
					)}
				</>
			}
		>
			{status?.connected && (
				<p className="mt-2 font-medium text-foreground text-sm">
					{status.phone}
					{status.profileName ? ` · ${status.profileName}` : ""}
				</p>
			)}
			{notConfigured && (
				<p className="mt-2 text-muted-foreground text-xs">
					WhatsApp is not set up on this server yet
				</p>
			)}
			{connectUrl && (
				<div className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-muted/60 p-4">
					<div className="rounded-lg bg-white p-3">
						<QRCode value={connectUrl} size={160} />
					</div>
					<p className="text-center text-xs text-foreground/60">
						Scan with your phone camera to open WhatsApp, then tap
						Send on the message it prepares
					</p>
					<a
						href={connectUrl}
						target="_blank"
						rel="noopener noreferrer"
						className="text-xs text-primary underline underline-offset-2"
					>
						Or open on this device →
					</a>
					<p className="text-center text-xs text-foreground/40">
						Link expires in 15 minutes
					</p>
				</div>
			)}
		</IntegrationPanel>
	);
}
