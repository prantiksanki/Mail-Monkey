"use client";

import { cn } from "@repo/ui";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { Switch } from "@repo/ui/components/switch";
import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	CheckIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUpdatePreferencesMutation } from "../lib/preferences-api";

const TONES = ["PROFESSIONAL", "CASUAL", "FORMAL", "FRIENDLY"] as const;
type Tone = (typeof TONES)[number];

interface OnboardingStepToneProps {
	initialTone: Tone;
	initialLearnFromWriting: boolean;
	onBack: () => void;
	onCompleted: () => void;
}

export function OnboardingStepTone({
	initialTone,
	initialLearnFromWriting,
	onBack,
	onCompleted,
}: OnboardingStepToneProps) {
	const t = useTranslations();
	const updatePreferences = useUpdatePreferencesMutation();
	const [tone, setTone] = useState<Tone>(initialTone);
	const [learnFromWriting, setLearnFromWriting] = useState(
		initialLearnFromWriting,
	);

	const onContinue = async () => {
		try {
			await updatePreferences.mutateAsync({ tone, learnFromWriting });
			onCompleted();
		} catch {
			// surfaced via updatePreferences.isError below
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.tone.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.tone.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.tone.description")}
			</p>

			<div className="mt-8 grid gap-2.5 sm:grid-cols-2">
				{TONES.map((option) => {
					const isSelected = tone === option;
					return (
						<button
							key={option}
							type="button"
							onClick={() => setTone(option)}
							className={cn(
								"flex items-start gap-3 rounded-xl border p-4 text-left transition-colors",
								isSelected
									? "border-primary bg-primary-soft"
									: "border-border bg-card hover:bg-muted",
							)}
						>
							<div className="min-w-0 flex-1">
								<p className="font-medium text-sm">
									{t(
										`onboarding.tone.options.${option}.name`,
									)}
								</p>
								<p className="mt-0.5 text-foreground/60 text-xs">
									{t(
										`onboarding.tone.options.${option}.description`,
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

			<div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
				<div>
					<p className="font-medium text-sm">
						{t("onboarding.tone.learnFromWriting.label")}
					</p>
					<p className="mt-0.5 max-w-sm text-foreground/60 text-xs">
						{t("onboarding.tone.learnFromWriting.description")}
					</p>
				</div>
				<Switch
					checked={learnFromWriting}
					onCheckedChange={setLearnFromWriting}
				/>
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
