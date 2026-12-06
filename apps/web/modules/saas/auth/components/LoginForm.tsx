"use client";

import { authClient } from "@repo/auth/client";
import { config as authConfig } from "@repo/auth/config";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { OrganizationInvitationAlert } from "@saas/organizations/components/OrganizationInvitationAlert";
import {
	AUTH_CONTROL,
	AUTH_OUTLINE,
	AUTH_TITLE,
	AuthShell,
} from "@saas/shared/components/AuthShell";
import { useRouter } from "@shared/hooks/router";
import { getSafeRedirectPath } from "@shared/lib/safe-redirect";
import { CheckCircle2Icon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { config } from "@/config";
import {
	type OAuthProvider,
	oAuthProviders,
} from "../constants/oauth-providers";
import { useAuthErrorMessages } from "../hooks/errors-messages";
import { useSession } from "../hooks/use-session";
import { SocialSigninButton } from "./SocialSigninButton";

export function LoginForm() {
	const t = useTranslations();
	const router = useRouter();
	const searchParams = useSearchParams();
	const { user, loaded: sessionLoaded } = useSession();
	const { getAuthErrorMessage } = useAuthErrorMessages();

	const invitationId = searchParams.get("invitationId");
	const redirectTo = searchParams.get("redirectTo");

	const redirectPath = invitationId
		? `/organization-invitation/${invitationId}`
		: getSafeRedirectPath(redirectTo, config.saas.redirectAfterSignIn);

	useEffect(() => {
		if (sessionLoaded && user) {
			// API routes (e.g. the single-sign-on hop) need a real page load;
			// the client router would try to fetch them as a page.
			if (redirectPath.startsWith("/api/")) {
				window.location.assign(redirectPath);
			} else {
				router.replace(redirectPath);
			}
		}
	}, [user, sessionLoaded]);

	const [magicLinkEmail, setMagicLinkEmail] = useState("");
	const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
	const [magicLinkError, setMagicLinkError] = useState<string | null>(null);
	const [magicLinkPending, setMagicLinkPending] = useState(false);

	const onMagicLinkSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setMagicLinkError(null);
		setMagicLinkPending(true);

		const { error } = await authClient.signIn.magicLink({
			email: magicLinkEmail,
			callbackURL: redirectPath,
		});

		setMagicLinkPending(false);

		if (error) {
			setMagicLinkError(
				getAuthErrorMessage(
					"code" in error ? (error.code as string) : undefined,
				),
			);
			return;
		}

		setMagicLinkSentTo(magicLinkEmail);
	};

	return (
		<AuthShell>
			<div className="mx-auto w-full max-w-sm space-y-4">
				<div className="flex flex-col space-y-3">
					<h1 className={AUTH_TITLE}>
						{t.rich("auth.login.title", {
							accent: (chunks) => (
								<em className="text-[#6a14c4] italic">
									{chunks}
								</em>
							),
						})}
					</h1>
					<p className="text-muted-foreground text-base">
						{t("auth.login.subtitle")}
					</p>
				</div>

				{invitationId && (
					<OrganizationInvitationAlert className="mb-6" />
				)}

				{authConfig.enableSignup && authConfig.enableSocialLogin && (
					<div className="space-y-2">
						{Object.keys(oAuthProviders).map((providerId) => (
							<SocialSigninButton
								key={providerId}
								provider={providerId as OAuthProvider}
								intent="login"
							/>
						))}
					</div>
				)}

				<div className="flex items-center gap-3">
					<div className="h-px flex-1 bg-border" />
					<span className="text-muted-foreground text-xs uppercase tracking-wider">
						{t("auth.login.continueWith")}
					</span>
					<div className="h-px flex-1 bg-border" />
				</div>

				{magicLinkSentTo ? (
					<div className="flex flex-col items-center space-y-2 text-center">
						<CheckCircle2Icon className="size-8 text-primary" />
						<p className="text-muted-foreground text-sm">
							{t("auth.login.hints.linkSent.message")}
						</p>
						<p className="text-muted-foreground text-sm">
							{magicLinkSentTo}
						</p>
					</div>
				) : (
					<form onSubmit={onMagicLinkSubmit} className="space-y-2">
						{magicLinkError && (
							<p className="text-destructive text-sm">
								{magicLinkError}
							</p>
						)}
						<Input
							className={AUTH_CONTROL}
							type="email"
							required
							autoComplete="email"
							placeholder="you@yourdomain.com"
							value={magicLinkEmail}
							onChange={(e) => setMagicLinkEmail(e.target.value)}
						/>
						<Button
							type="submit"
							variant="secondary"
							className={AUTH_OUTLINE}
							loading={magicLinkPending}
						>
							{t("auth.login.sendMagicLink")}
						</Button>
					</form>
				)}

				{authConfig.enablePasswordLogin && (
					<p className="text-muted-foreground text-sm text-center">
						<Link
							href="/auth/forgot-password"
							className="font-medium underline underline-offset-4 hover:text-foreground/70"
						>
							{t("auth.login.forgotPassword")}
						</Link>
					</p>
				)}

				{authConfig.enableSignup && (
					<p className="text-muted-foreground text-sm text-center">
						{t("auth.login.dontHaveAnAccount")}{" "}
						<Link
							href="/auth/signup"
							className="font-medium underline underline-offset-4 hover:text-foreground/70"
						>
							{t("auth.login.createAnAccount")}
						</Link>
					</p>
				)}
			</div>
		</AuthShell>
	);
}
