import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	linkSocial: vi.fn(),
	getSession: vi.fn(),
	verificationCreate: vi.fn(),
	verificationFindFirst: vi.fn(),
	verificationDeleteMany: vi.fn(),
	getMailboxesByUserId: vi.fn(),
	resolveUserPlan: vi.fn(),
	canConnectMailbox: vi.fn(),
}));

vi.mock("@repo/auth", () => ({
	auth: {
		api: {
			linkSocialAccount: mocks.linkSocial,
			getSession: mocks.getSession,
		},
		$context: Promise.resolve({
			authCookies: {
				sessionToken: { name: "better-auth.session_token" },
			},
		}),
	},
}));

vi.mock("@repo/database", () => ({
	db: {
		verification: {
			create: mocks.verificationCreate,
			findFirst: mocks.verificationFindFirst,
			deleteMany: mocks.verificationDeleteMany,
		},
	},
	getMailboxesByUserId: mocks.getMailboxesByUserId,
}));

vi.mock("@repo/payments/lib/plan-limits", () => ({
	canConnectMailbox: mocks.canConnectMailbox,
}));

vi.mock("../modules/payments/lib/resolve-plan", () => ({
	resolveUserPlan: mocks.resolveUserPlan,
}));

vi.mock("@repo/logs", () => ({
	logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock("@repo/utils", () => ({
	getBaseUrl: () => "https://app.test",
}));

import { linkRedirect, mobileLinkRouter } from "./mobile-link";

const TOKEN = "session-token.signature";
const TICKET = "t".repeat(43);
const ENV_KEYS = [
	"GOOGLE_CLIENT_ID",
	"GOOGLE_CLIENT_SECRET",
	"ZOOM_CLIENT_ID",
	"ZOOM_CLIENT_SECRET",
	"ZOHO_CLIENT_ID",
	"ZOHO_CLIENT_SECRET",
] as const;
const savedEnv: Record<string, string | undefined> = {};

function requestTicket(body: unknown, authorization = `Bearer ${TOKEN}`) {
	return mobileLinkRouter.request("/ticket", {
		method: "POST",
		headers: { authorization, "content-type": "application/json" },
		body: JSON.stringify(body),
	});
}

function ticketIdentifier(ticket: string) {
	return `mobile-link:${createHash("sha256").update(ticket).digest("hex")}`;
}

function storedTicket(
	overrides: Partial<{ expiresAt: Date; value: string }> = {},
) {
	return {
		identifier: ticketIdentifier(TICKET),
		value: JSON.stringify({ token: TOKEN, provider: "zoom", userId: "u1" }),
		expiresAt: new Date(Date.now() + 60_000),
		...overrides,
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	for (const key of ENV_KEYS) {
		savedEnv[key] = process.env[key];
	}
	process.env.GOOGLE_CLIENT_ID = "g";
	process.env.GOOGLE_CLIENT_SECRET = "g";
	process.env.ZOOM_CLIENT_ID = "z";
	process.env.ZOOM_CLIENT_SECRET = "z";
	delete process.env.ZOHO_CLIENT_ID;
	delete process.env.ZOHO_CLIENT_SECRET;
	mocks.getSession.mockResolvedValue({ user: { id: "u1" } });
	mocks.getMailboxesByUserId.mockResolvedValue([]);
	mocks.resolveUserPlan.mockResolvedValue("free");
	mocks.canConnectMailbox.mockReturnValue(true);
});

afterEach(() => {
	for (const key of ENV_KEYS) {
		if (savedEnv[key] === undefined) {
			delete process.env[key];
		} else {
			process.env[key] = savedEnv[key];
		}
	}
});

describe("POST /ticket", () => {
	it("issues a single-use ticket bound to the caller's session", async () => {
		const res = await requestTicket({ provider: "zoom" });
		expect(res.status).toBe(200);
		const { url } = (await res.json()) as { url: string };
		const ticket = new URL(url).searchParams.get("ticket") ?? "";
		expect(
			url.startsWith("https://app.test/api/mobile-link/start?ticket="),
		).toBe(true);
		const created = mocks.verificationCreate.mock.calls[0][0].data;
		// Only the hash of the ticket is stored.
		expect(created.identifier).toBe(ticketIdentifier(ticket));
		expect(JSON.parse(created.value)).toEqual({
			token: TOKEN,
			provider: "zoom",
			userId: "u1",
		});
		expect(created.expiresAt.getTime()).toBeLessThanOrEqual(
			Date.now() + 120_000,
		);
	});

	it("rejects calls without a session", async () => {
		mocks.getSession.mockResolvedValue(null);
		expect((await requestTicket({ provider: "zoom" })).status).toBe(401);
	});

	it("rejects unknown providers", async () => {
		expect((await requestTicket({ provider: "github" })).status).toBe(400);
	});

	it("reports providers without server credentials", async () => {
		const res = await requestTicket({ provider: "zoho" });
		expect(res.status).toBe(409);
		expect(await res.json()).toMatchObject({
			error: "not_configured",
			code: "NOT_CONFIGURED",
		});
	});

	it("enforces the plan's mailbox limit for new mailboxes", async () => {
		mocks.canConnectMailbox.mockReturnValue(false);
		const res = await requestTicket({ provider: "google" });
		expect(res.status).toBe(403);
		expect(mocks.verificationCreate).not.toHaveBeenCalled();
	});

	it("allows reconnecting an existing Google mailbox regardless of the limit", async () => {
		mocks.canConnectMailbox.mockReturnValue(false);
		mocks.getMailboxesByUserId.mockResolvedValue([{ provider: "GOOGLE" }]);
		const res = await requestTicket({
			provider: "google",
			reconnect: true,
		});
		expect(res.status).toBe(200);
	});

	it("refuses a reconnect with nothing to reconnect", async () => {
		const res = await requestTicket({
			provider: "google",
			reconnect: true,
		});
		expect(res.status).toBe(409);
	});
});

describe("GET /start", () => {
	it("burns the ticket and redirects to the provider with the state cookie", async () => {
		mocks.verificationFindFirst.mockResolvedValue(storedTicket());
		mocks.linkSocial.mockResolvedValue(
			new Response(JSON.stringify({ url: "https://zoom.test/oauth" }), {
				status: 200,
				headers: { "set-cookie": "better-auth.state=abc; Path=/" },
			}),
		);

		const res = await mobileLinkRouter.request(`/start?ticket=${TICKET}`);

		expect(mocks.verificationDeleteMany).toHaveBeenCalledWith({
			where: { identifier: ticketIdentifier(TICKET) },
		});
		expect(res.status).toBe(302);
		expect(res.headers.get("location")).toBe("https://zoom.test/oauth");
		expect(res.headers.get("set-cookie")).toContain(
			"better-auth.state=abc",
		);
		// The browser never receives the app's session.
		expect(res.headers.get("set-cookie")).not.toContain(TOKEN);
		const call = mocks.linkSocial.mock.calls[0][0];
		expect(call.body.provider).toBe("zoom");
		expect(call.body.callbackURL).toBe(
			"https://app.test/api/mobile-link/complete?provider=zoom",
		);
		expect(call.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
	});

	it("rejects unknown or reused tickets", async () => {
		mocks.verificationFindFirst.mockResolvedValue(null);
		const res = await mobileLinkRouter.request(`/start?ticket=${TICKET}`);
		expect(res.headers.get("location")).toBe(
			"mailmonkey://auth-callback?error=invalid_request",
		);
		expect(mocks.linkSocial).not.toHaveBeenCalled();
	});

	it("rejects expired tickets", async () => {
		mocks.verificationFindFirst.mockResolvedValue(
			storedTicket({ expiresAt: new Date(Date.now() - 1) }),
		);
		const res = await mobileLinkRouter.request(`/start?ticket=${TICKET}`);
		expect(res.headers.get("location")).toBe(
			"mailmonkey://auth-callback?error=expired",
		);
		expect(mocks.linkSocial).not.toHaveBeenCalled();
	});

	it("rejects a ticket whose session is gone or belongs to someone else", async () => {
		mocks.verificationFindFirst.mockResolvedValue(storedTicket());
		mocks.getSession.mockResolvedValue({ user: { id: "someone-else" } });
		const res = await mobileLinkRouter.request(`/start?ticket=${TICKET}`);
		expect(res.headers.get("location")).toBe(
			"mailmonkey://auth-callback?error=no_session",
		);
	});
});

describe("return to the app", () => {
	it("deep-links the connected provider back", async () => {
		const res = await mobileLinkRouter.request("/complete?provider=google");
		expect(res.headers.get("location")).toBe(
			"mailmonkey://auth-callback?linked=google",
		);
	});

	it("passes OAuth errors back as sanitized codes", async () => {
		const res = await mobileLinkRouter.request(
			"/error?error=access_denied",
		);
		expect(res.headers.get("location")).toBe(
			"mailmonkey://auth-callback?error=access_denied",
		);
		expect(linkRedirect({ error: "<script>" })).toBe(
			"mailmonkey://auth-callback?error=script",
		);
	});
});
