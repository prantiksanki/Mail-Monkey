"use client";

import { authClient } from "@repo/auth/client";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { useRouter } from "@shared/hooks/router";
import { clearCache } from "@shared/lib/cache";
import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	CheckIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { config } from "@/config";

interface OnboardingStepCompleteProps {
	onBack: () => void;
}

export function OnboardingStepComplete({
	onBack,
}: OnboardingStepCompleteProps) {
	const t = useTranslations();
	const router = useRouter();
	const [finishing, setFinishing] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleFinish = async () => {
		setFinishing(true);
		setError(null);
		try {
			await authClient.updateUser({ onboardingComplete: true });
			await clearCache();
			router.replace(config.saas.redirectAfterSignIn);
		} catch {
			setFinishing(false);
			setError(t("onboarding.notifications.accountSetupFailed"));
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.complete.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.complete.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.complete.description")}
			</p>

			<div className="mt-8 flex items-center gap-3 rounded-xl border border-primary/20 bg-primary-soft/40 p-4">
				<div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
					<CheckIcon className="size-5" strokeWidth={3} />
				</div>
				<p className="text-sm">{t("onboarding.complete.summary")}</p>
			</div>

			{error && (
				<Alert variant="error" className="mt-4">
					<AlertTriangleIcon />
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			<div className="mt-8 flex items-center justify-between">
				<Button variant="ghost" onClick={onBack} disabled={finishing}>
					<ArrowLeftIcon className="mr-2 size-4" />
					{t("onboarding.back")}
				</Button>
				<Button onClick={handleFinish} loading={finishing}>
					{t("onboarding.complete.finish")}
					<ArrowRightIcon className="ml-2 size-4" />
				</Button>
			</div>
		</div>
	);
}
