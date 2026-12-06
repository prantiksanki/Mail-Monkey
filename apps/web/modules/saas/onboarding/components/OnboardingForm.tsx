"use client";

import { useRouter } from "@shared/hooks/router";
import { useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { withQuery } from "ufo";
import { usePreferencesQuery } from "../lib/preferences-api";
import {
	ONBOARDING_STEPS,
	OnboardingShell,
	type OnboardingStepKey,
} from "./OnboardingShell";
import { OnboardingStepComplete } from "./OnboardingStepComplete";
import { OnboardingStepMailboxes } from "./OnboardingStepMailboxes";
import { OnboardingStepPermissions } from "./OnboardingStepPermissions";
import { OnboardingStepPriorities } from "./OnboardingStepPriorities";
import { OnboardingStepProfile } from "./OnboardingStepProfile";
import { OnboardingStepTasks } from "./OnboardingStepTasks";
import { OnboardingStepTone } from "./OnboardingStepTone";
import { OnboardingStepWorkingHours } from "./OnboardingStepWorkingHours";

function parseStep(raw: string | null): OnboardingStepKey {
	if (raw && (ONBOARDING_STEPS as readonly string[]).includes(raw)) {
		return raw as OnboardingStepKey;
	}
	return "profile";
}

export function OnboardingForm() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const currentStep = parseStep(searchParams.get("step"));
	const { data: preferences, isLoading: preferencesLoading } =
		usePreferencesQuery();

	const goToStep = useCallback(
		(step: OnboardingStepKey) => {
			const next = new URLSearchParams(searchParams.toString());
			next.set("step", step);
			router.replace(withQuery("", Object.fromEntries(next.entries())));
		},
		[router, searchParams],
	);

	const hasScheduling = preferences?.tasks?.includes("SCHEDULING") ?? false;
	const visibleSteps = hasScheduling
		? ONBOARDING_STEPS
		: ONBOARDING_STEPS.filter((step) => step !== "workingHours");

	// "tasks" onward depend on preferences loaded from the server (initial
	// values, and the "did they pick scheduling" branch below) — avoid
	// mounting those steps with stale defaults while the fetch is in flight.
	const needsPreferences =
		currentStep !== "profile" && currentStep !== "mailboxes";

	return (
		<OnboardingShell currentStep={currentStep} visibleSteps={visibleSteps}>
			{needsPreferences && preferencesLoading ? (
				<div className="h-64 animate-pulse rounded-xl bg-muted" />
			) : (
				<>
					{currentStep === "profile" && (
						<OnboardingStepProfile
							onCompleted={() => goToStep("mailboxes")}
						/>
					)}
					{currentStep === "mailboxes" && (
						<OnboardingStepMailboxes
							onBack={() => goToStep("profile")}
							onCompleted={() => goToStep("tasks")}
						/>
					)}
					{currentStep === "tasks" && (
						<OnboardingStepTasks
							initialTasks={preferences?.tasks ?? []}
							onBack={() => goToStep("mailboxes")}
							onCompleted={() => goToStep("tone")}
						/>
					)}
					{currentStep === "tone" && (
						<OnboardingStepTone
							initialTone={preferences?.tone ?? "PROFESSIONAL"}
							initialLearnFromWriting={
								preferences?.learnFromWriting ?? false
							}
							onBack={() => goToStep("tasks")}
							onCompleted={() => goToStep("priorities")}
						/>
					)}
					{currentStep === "priorities" && (
						<OnboardingStepPriorities
							initialPriorities={preferences?.priorities ?? []}
							onBack={() => goToStep("tone")}
							onCompleted={() =>
								goToStep(
									hasScheduling
										? "workingHours"
										: "permissions",
								)
							}
						/>
					)}
					{currentStep === "workingHours" && (
						<OnboardingStepWorkingHours
							initialTimezone={preferences?.timezone ?? null}
							initialWorkingDays={preferences?.workingDays ?? []}
							initialWorkingHoursStart={
								preferences?.workingHoursStart ?? null
							}
							initialWorkingHoursEnd={
								preferences?.workingHoursEnd ?? null
							}
							onBack={() => goToStep("priorities")}
							onCompleted={() => goToStep("permissions")}
						/>
					)}
					{currentStep === "permissions" && (
						<OnboardingStepPermissions
							initialPermission={
								preferences?.sendPermission ?? "DRAFT_ONLY"
							}
							onBack={() =>
								goToStep(
									hasScheduling
										? "workingHours"
										: "priorities",
								)
							}
							onCompleted={() => goToStep("complete")}
						/>
					)}
					{currentStep === "complete" && (
						<OnboardingStepComplete
							onBack={() => goToStep("permissions")}
						/>
					)}
				</>
			)}
		</OnboardingShell>
	);
}
