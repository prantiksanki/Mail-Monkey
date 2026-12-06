"use client";

import { authClient } from "@repo/auth/client";
import { cn } from "@repo/ui";
import { SocialButton } from "@repo/ui/components/social-button";
import { getBaseUrl } from "@repo/utils";
import { AUTH_SOCIAL } from "@saas/shared/components/AuthShell";
import { getSafeRedirectPath } from "@shared/lib/safe-redirect";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { parseAsString, useQueryState } from "nuqs";
import { useState } from "react";
import { config } from "@/config";
import { oAuthProviders } from "../constants/oauth-providers";

export function SocialSigninButton({
	provider,
	intent,
	className,
}: {
	provider: keyof typeof oAuthProviders;
	intent: "login" | "signup";
	className?: string;
}) {
	const t = useTranslations();
	const [invitationId] = useQueryState("invitationId", parseAsString);
	const [redirectTo] = useQueryState("redirectTo", parseAsString);
	const [isLoading, setIsLoading] = useState(false);
	const providerData = oAuthProviders[provider];

	// Honour ?redirectTo (e.g. the single-sign-on hop back to another domain);
	// getSafeRedirectPath only accepts same-origin paths.
	const redirectPath = invitationId
		? `/organization-invitation/${invitationId}`
		: getSafeRedirectPath(redirectTo, config.saas.redirectAfterSignIn);

	const onSignin = async () => {
		// The `sign_up` conversion is fired server-side from the better-auth
		// user-creation hook (see packages/auth/lib/analytics-events.ts) so it
		// counts once per real signup, not once per button click.
		setIsLoading(true);

		// OAuth state is kept in a cookie on the domain that starts the login,
		// but the provider always returns to the auth origin (the site URL).
		// Starting a social login on any other domain (e.g. mailmonkey.app)
		// therefore ends in "state_mismatch". On another domain, hop to the
		// auth origin's single-sign-on route instead: login runs there and
		// the user is sent back here signed in.
		const authOrigin = new URL(getBaseUrl()).origin;
		if (window.location.origin !== authOrigin) {
			const sso = new URL("/api/sso/authorize", authOrigin);
			sso.searchParams.set("site", window.location.hostname);
			sso.searchParams.set("next", redirectPath);
			window.location.assign(sso.toString());
			return;
		}

		const callbackURL = new URL(redirectPath, window.location.origin);
		const { error } = await authClient.signIn.social({
			provider,
			callbackURL: callbackURL.toString(),
		});
		if (error) {
			setIsLoading(false);
		}
	};

	return (
		<SocialButton
			brand={provider}
			appearance="white"
			fullWidth
			onClick={() => onSignin()}
			disabled={isLoading}
			aria-busy={isLoading}
			className={cn(AUTH_SOCIAL, className)}
		>
			{intent === "signup"
				? t("auth.signup.connectWithProvider", {
						provider: providerData.consumerName,
					})
				: t("auth.login.loginWithProvider", {
						provider: providerData.name,
					})}
			{/* Keeps the company name in the button's accessible name. */}
			<span className="sr-only"> ({providerData.name})</span>
			{isLoading && (
				<LoaderCircleIcon className="ml-2 inline size-4 animate-spin" />
			)}
		</SocialButton>
	);
}
