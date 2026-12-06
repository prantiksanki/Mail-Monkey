"use client";

import { cn } from "@repo/ui";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	CheckIcon,
	MessageCircleQuestionIcon,
	PenLineIcon,
	SendIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUpdatePreferencesMutation } from "../lib/preferences-api";

const PERMISSIONS = ["DRAFT_ONLY", "ASK_BEFORE_SENDING", "AUTO_SEND"] as const;
type Permission = (typeof PERMISSIONS)[number];

const PERMISSION_ICON: Record<Permission, typeof PenLineIcon> = {
	DRAFT_ONLY: PenLineIcon,
	ASK_BEFORE_SENDING: MessageCircleQuestionIcon,
	AUTO_SEND: SendIcon,
};

interface OnboardingStepPermissionsProps {
	initialPermission: Permission;
	onBack: () => void;
	onCompleted: () => void;
}

export function OnboardingStepPermissions({
	initialPermission,
	onBack,
	onCompleted,
}: OnboardingStepPermissionsProps) {
	const t = useTranslations();
	const updatePreferences = useUpdatePreferencesMutation();
	const [permission, setPermission] = useState<Permission>(initialPermission);

	const onContinue = async () => {
		try {
			await updatePreferences.mutateAsync({ sendPermission: permission });
			onCompleted();
		} catch {
			// surfaced via updatePreferences.isError below
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.permissions.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.permissions.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.permissions.description")}
			</p>

			<div className="mt-8 grid gap-2.5">
				{PERMISSIONS.map((option) => {
					const isSelected = permission === option;
					const Icon = PERMISSION_ICON[option];
					return (
						<button
							key={option}
							type="button"
							onClick={() => setPermission(option)}
							className={cn(
								"flex items-start gap-3 rounded-xl border p-4 text-left transition-colors",
								isSelected
									? "border-primary bg-primary-soft"
									: "border-border bg-card hover:bg-muted",
							)}
						>
							<span
								className={cn(
									"flex size-10 shrink-0 items-center justify-center rounded-lg",
									isSelected
										? "bg-background text-primary-deep"
										: "bg-muted text-foreground/60",
								)}
							>
								<Icon className="size-5" />
							</span>
							<div className="min-w-0 flex-1">
								<p className="font-medium text-sm">
									{t(
										`onboarding.permissions.options.${option}.name`,
									)}
								</p>
								<p className="mt-0.5 text-foreground/60 text-xs">
									{t(
										`onboarding.permissions.options.${option}.description`,
									)}
								</p>
							</div>
							<span
								className={cn(
									"flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
									isSelected
										? "border-primary bg-primary text-primary-foreground"
										: "border-border",
								)}
							>
								{isSelected && (
									<CheckIcon
										className="size-3.5"
										strokeWidth={3}
									/>
								)}
							</span>
						</button>
					);
				})}
			</div>

			{updatePreferences.isError && (
				<Alert variant="error" className="mt-4">
					<AlertTriangleIcon />
					<AlertDescription>
						{t("onboarding.notifications.preferencesSaveFailed")}
					</AlertDescription>
				</Alert>
			)}

			<div className="mt-8 flex items-center justify-between">
				<Button
					variant="ghost"
					onClick={onBack}
					disabled={updatePreferences.isPending}
				>
					<ArrowLeftIcon className="mr-2 size-4" />
					{t("onboarding.back")}
				</Button>
				<Button
					onClick={onContinue}
					loading={updatePreferences.isPending}
				>
					{t("onboarding.continue")}
					<ArrowRightIcon className="ml-2 size-4" />
				</Button>
			</div>
		</div>
	);
}
