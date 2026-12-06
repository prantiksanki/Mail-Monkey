"use client";

import { cn } from "@repo/ui";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	BriefcaseIcon,
	CalendarIcon,
	CheckIcon,
	ClockIcon,
	HeartIcon,
	StarIcon,
	UsersIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUpdatePreferencesMutation } from "../lib/preferences-api";

const PRIORITIES = [
	"CLIENTS",
	"WORK",
	"MEETINGS",
	"PEOPLE",
	"DEADLINES",
	"PERSONAL",
] as const;
type Priority = (typeof PRIORITIES)[number];

const PRIORITY_ICON: Record<Priority, typeof UsersIcon> = {
	CLIENTS: UsersIcon,
	WORK: BriefcaseIcon,
	MEETINGS: CalendarIcon,
	PEOPLE: StarIcon,
	DEADLINES: ClockIcon,
	PERSONAL: HeartIcon,
};

interface OnboardingStepPrioritiesProps {
	initialPriorities: Priority[];
	onBack: () => void;
	onCompleted: () => void;
}

export function OnboardingStepPriorities({
	initialPriorities,
	onBack,
	onCompleted,
}: OnboardingStepPrioritiesProps) {
	const t = useTranslations();
	const updatePreferences = useUpdatePreferencesMutation();
	const [selected, setSelected] = useState<Set<Priority>>(
		new Set(initialPriorities),
	);

	const toggle = (priority: Priority) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(priority)) {
				next.delete(priority);
			} else {
				next.add(priority);
			}
			return next;
		});
	};

	const onContinue = async () => {
		try {
			await updatePreferences.mutateAsync({
				priorities: Array.from(selected),
			});
			onCompleted();
		} catch {
			// surfaced via updatePreferences.isError below
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.priorities.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.priorities.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.priorities.description")}
			</p>

			<div className="mt-8 grid gap-2.5 sm:grid-cols-2">
				{PRIORITIES.map((priority) => {
					const isSelected = selected.has(priority);
					const Icon = PRIORITY_ICON[priority];
					return (
						<button
							key={priority}
							type="button"
							onClick={() => toggle(priority)}
							className={cn(
								"flex items-center gap-3 rounded-xl border p-4 text-left transition-colors",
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
							<p className="min-w-0 flex-1 font-medium text-sm">
								{t(`onboarding.priorities.options.${priority}`)}
							</p>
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
					disabled={selected.size === 0}
					loading={updatePreferences.isPending}
				>
					{t("onboarding.continue")}
					<ArrowRightIcon className="ml-2 size-4" />
				</Button>
			</div>
		</div>
	);
}
