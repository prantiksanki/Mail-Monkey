import { createHash, randomBytes } from "node:crypto";
import { auth } from "@repo/auth";
import { db, getMailboxesByUserId } from "@repo/database";
import { logger } from "@repo/logs";
import { canConnectMailbox } from "@repo/payments/lib/plan-limits";
import { getBaseUrl } from "@repo/utils";
import { Hono } from "hono";

import { resolveUserPlan } from "../modules/payments/lib/resolve-plan";
import { appRedirect, MOBILE_REDIRECT_URI } from "./mobile-auth";

/**
 * "Connect an account" hand-off for the native mobile app — the same Better
 * Auth `linkSocial` flow the web Integrations page uses (Gmail, Outlook,
 * Google Calendar/Meet scopes, Zoom, Zoho Meeting), run in the system browser
 * because providers block OAuth in embedded webviews.
 *
 * 1. POST /mobile-link/ticket {provider, reconnect?} — called by the app with
 *    its bearer session. Returns a single-use, 2-minute ticket URL.
 * 2. GET  /mobile-link/start?ticket — opened in the system browser. Burns the
 *    ticket, starts `linkSocial` for that user (bearer header, server-side; no
 *    session cookie is ever given to the browser) and redirects to the
 *    provider with Better Auth's OAuth state cookies.
 * 3. Provider → /api/auth/callback/<provider> — Better Auth links the account
 *    to the user stored in the OAuth state; the existing account hooks create
 *    the mailbox / store the meeting tokens, exactly as on the web.
 * 4. → /mobile-link/complete?provider → mailmonkey://auth-callback?linked=…
 *
 * The ticket is a random 256-bit value stored hashed; it's useless after its
 * first use or after 2 minutes.
 */

const TICKET_TTL_MS = 2 * 60 * 1000;
const IDENTIFIER_PREFIX = "mobile-link:";
const TICKET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const MOBILE_LINK_PROVIDERS = [
	"google",
	"microsoft",
	"zoom",
	"zoho",
] as const;
export type MobileLinkProvider = (typeof MOBILE_LINK_PROVIDERS)[number];

/** Providers whose link creates a mailbox (subject to the plan's limit). */
const MAILBOX_PROVIDERS: Record<string, "GOOGLE" | "OUTLOOK"> = {
	google: "GOOGLE",
	microsoft: "OUTLOOK",
};

export function isMobileLinkProvider(
	value: unknown,
): value is MobileLinkProvider {
	return (
		typeof value === "string" &&
		(MOBILE_LINK_PROVIDERS as readonly string[]).includes(value)
	);
}

/** Whether this environment has OAuth credentials for the provider. */
export function isProviderConfigured(provider: MobileLinkProvider): boolean {
	const prefix = provider.toUpperCase();
	return Boolean(
		process.env[`${prefix}_CLIENT_ID`] &&
			process.env[`${prefix}_CLIENT_SECRET`],
	);
}

function ticketIdentifier(ticket: string): string {
	return (
		IDENTIFIER_PREFIX + createHash("sha256").update(ticket).digest("hex")
	);
}

function bearerToken(header: string | undefined): string | undefined {
	const match = header?.match(/^Bearer\s+(\S+)$/i);
	return match?.[1];
}

/** App deep link back after linking (same intent filter as sign-in). */
export function linkRedirect(
	params: { linked: MobileLinkProvider } | { error: string },
): string {
	return "linked" in params
		? `${MOBILE_REDIRECT_URI}?linked=${params.linked}`
		: appRedirect({ error: params.error });
}

export const mobileLinkRouter = new Hono()
	.post("/ticket", async (c) => {
		const session = await auth.api.getSession({
			headers: c.req.raw.headers,
		});
		const token = bearerToken(c.req.header("authorization"));
		if (!session || !token) {
			return c.json(
				{ error: "unauthorized", code: "UNAUTHORIZED", message: "" },
				401,
			);
		}

		const body = (await c.req.json().catch(() => null)) as {
			provider?: unknown;
			reconnect?: unknown;
		} | null;
		const provider = body?.provider;
		if (!isMobileLinkProvider(provider)) {
			return c.json(
				{
					error: "invalid_request",
					code: "BAD_REQUEST",
					message: "This integration isn't supported.",
				},
				400,
			);
		}
		if (!isProviderConfigured(provider)) {
			return c.json(
				{
					error: "not_configured",
					code: "NOT_CONFIGURED",
					message:
						"This integration hasn't been set up on the server yet.",
				},
				409,
			);
		}

		// Same mailbox limit as connecting an IMAP mailbox. A reconnect (e.g.
		// granting Google Calendar/Meet access) re-links an existing account,
		// so it doesn't add a mailbox — but it needs one of that provider.
		const mailboxProvider = MAILBOX_PROVIDERS[provider];
		if (mailboxProvider) {
			const mailboxes = await getMailboxesByUserId(session.user.id);
			if (body?.reconnect === true) {
				if (!mailboxes.some((m) => m.provider === mailboxProvider)) {
					return c.json(
						{
							error: "nothing_to_reconnect",
							code: "CONFLICT",
							message: "Connect this account first.",
						},
						409,
					);
				}
			} else {
				const planId = await resolveUserPlan(session.user.id);
				if (!canConnectMailbox(planId, mailboxes.length)) {
					return c.json(
						{
							error: "mailbox_limit",
							code: "FORBIDDEN",
							message:
								"Your plan doesn't allow connecting another mailbox. Start your trial or upgrade to add more.",
						},
						403,
					);
				}
			}
		}

		const ticket = randomBytes(32).toString("base64url");
		await db.verification.create({
			data: {
				identifier: ticketIdentifier(ticket),
				value: JSON.stringify({
					token,
					provider,
					userId: session.user.id,
				}),
				expiresAt: new Date(Date.now() + TICKET_TTL_MS),
			},
		});

		return c.json({
			url: `${getBaseUrl()}/api/mobile-link/start?ticket=${ticket}`,
			expiresAt: new Date(Date.now() + TICKET_TTL_MS).toISOString(),
		});
	})
	.get("/start", async (c) => {
		const ticket = c.req.query("ticket");
		if (!ticket || !TICKET_PATTERN.test(ticket)) {
			return c.redirect(linkRedirect({ error: "invalid_request" }));
		}

		const identifier = ticketIdentifier(ticket);
		const record = await db.verification.findFirst({
			where: { identifier },
		});
		if (!record) {
			return c.redirect(linkRedirect({ error: "invalid_request" }));
		}
		// Single use: burn the ticket before anything else.
		await db.verification.deleteMany({ where: { identifier } });
		if (record.expiresAt.getTime() < Date.now()) {
			return c.redirect(linkRedirect({ error: "expired" }));
		}

		let stored: { token?: string; provider?: unknown; userId?: string };
		try {
			stored = JSON.parse(record.value);
		} catch {
			return c.redirect(linkRedirect({ error: "invalid_request" }));
		}
		const { token, provider, userId } = stored;
		if (!token || !userId || !isMobileLinkProvider(provider)) {
			return c.redirect(linkRedirect({ error: "invalid_request" }));
		}

		// Act as the app's session, server-side only.
		const headers = new Headers({ authorization: `Bearer ${token}` });
		const session = await auth.api.getSession({ headers });
		if (session?.user.id !== userId) {
			return c.redirect(linkRedirect({ error: "no_session" }));
		}

		const base = getBaseUrl();
		try {
			const response = await auth.api.linkSocialAccount({
				body: {
					provider,
					callbackURL: `${base}/api/mobile-link/complete?provider=${provider}`,
					errorCallbackURL: `${base}/api/mobile-link/error`,
					disableRedirect: true,
				},
				headers,
				asResponse: true,
			});
			const { url } = (await response.json()) as { url?: string };
			if (!response.ok || !url) {
				return c.redirect(
					linkRedirect({ error: "provider_unavailable" }),
				);
			}
			// Keep Better Auth's OAuth state cookie(s) so its callback can
			// verify the flow when the browser comes back.
			const redirect = new Response(null, {
				status: 302,
				headers: { Location: url },
			});
			for (const cookie of response.headers.getSetCookie()) {
				redirect.headers.append("Set-Cookie", cookie);
			}
			return redirect;
		} catch (error) {
			logger.error("[mobile-link] failed to start account linking", {
				provider,
				error: error instanceof Error ? error.message : String(error),
			});
			return c.redirect(linkRedirect({ error: "provider_unavailable" }));
		}
	})
	.get("/complete", (c) => {
		const provider = c.req.query("provider");
		return c.redirect(
			isMobileLinkProvider(provider)
				? linkRedirect({ linked: provider })
				: linkRedirect({ error: "invalid_request" }),
		);
	})
	.get("/error", (c) =>
		c.redirect(
			linkRedirect({ error: c.req.query("error") ?? "oauth_failed" }),
		),
	);
