"use client";

import { config as authConfig } from "@repo/auth/config";
import { SocialButton } from "@repo/ui/components/social-button";
import { OrganizationInvitationAlert } from "@saas/organizations/components/OrganizationInvitationAlert";
import {
	AUTH_SOCIAL,
	AUTH_TITLE,
	AuthShell,
} from "@saas/shared/components/AuthShell";
import { getSafeRedirectPath } from "@shared/lib/safe-redirect";
import { MailIcon } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { config } from "@/config";
import { useSession } from "@/modules/saas/auth/hooks/use-session";
import {
	type OAuthProvider,
	oAuthProviders,
} from "../constants/oauth-providers";
import { SocialSigninButton } from "./SocialSigninButton";

export function SignupForm() {
	const t = useTranslations();
	const router = useRouter();
	const { user, loaded: sessionLoaded } = useSession();
	const searchParams = useSearchParams();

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

	return (
		<AuthShell>
			<div className="space-y-6">
				<div className="space-y-3">
					<h1 className={AUTH_TITLE}>
						{t.rich("auth.signup.title", {
							accent: (chunks) => (
								<em className="text-[#6a14c4] italic">
									{chunks}
								</em>
							),
						})}
					</h1>
					<p className="text-[17px] text-muted-foreground leading-relaxed">
						{t("auth.signup.message")}
					</p>
				</div>

				{invitationId && (
					<OrganizationInvitationAlert className="mb-6" />
				)}

				<div className="space-y-3">
					{authConfig.enableSignup &&
						authConfig.enableSocialLogin &&
						Object.keys(oAuthProviders).map((providerId) => (
							<SocialSigninButton
								key={providerId}
								provider={providerId as OAuthProvider}
								intent="signup"
							/>
						))}

					<SocialButton
						brand="custom"
						config={{
							label: "custom email",
							icon: (
								<MailIcon className="size-5 text-[#6a14c4]" />
							),
						}}
						appearance="white"
						fullWidth
						href="/auth/connect-mailbox"
						className={AUTH_SOCIAL}
					>
						Connect with custom email
					</SocialButton>
				</div>

				<p className="text-muted-foreground text-xs">
					By clicking continue, you agree to our{" "}
					<a
						href="/legal/terms"
						className="underline underline-offset-4 hover:text-foreground/70"
					>
						Terms of Service
					</a>{" "}
					and{" "}
					<a
						href="/legal/privacy-policy"
						className="underline underline-offset-4 hover:text-foreground/70"
					>
						Privacy Policy
					</a>
					.
				</p>
			</div>
		</AuthShell>
	);
}
