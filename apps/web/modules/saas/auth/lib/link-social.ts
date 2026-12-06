import { authClient } from "@repo/auth/client";
import { getBaseUrl } from "@repo/utils";

type LinkSocialInput = Parameters<typeof authClient.linkSocial>[0];

/**
 * Connect an OAuth account (mailbox, calendar, ...). Better Auth keeps the
 * OAuth state in a cookie on the host that starts the flow, but the provider
 * always returns to the auth origin (the site URL). On another domain
 * (mailmonkey.app) start the flow on the auth origin instead and come back.
 */
export function linkSocial(input: LinkSocialInput) {
	const authOrigin = new URL(getBaseUrl()).origin;
	if (
		typeof window !== "undefined" &&
		window.location.origin !== authOrigin
	) {
		const url = new URL("/api/sso/link", authOrigin);
		url.searchParams.set("site", window.location.hostname);
		url.searchParams.set("provider", String(input.provider));
		url.searchParams.set(
			"callbackURL",
			new URL(
				input.callbackURL ?? window.location.href,
				window.location.origin,
			).toString(),
		);
		window.location.assign(url.toString());
		return Promise.resolve(undefined);
	}
	return authClient.linkSocial(input);
}
