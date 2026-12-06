"use client";

import { cn } from "@repo/ui";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import { FormDescription, FormItem, FormLabel } from "@repo/ui/components/form";
import { Input } from "@repo/ui/components/input";
import { AlertTriangleIcon, ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUpdatePreferencesMutation } from "../lib/preferences-api";

const DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function detectTimezone(): string {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone;
	} catch {
		return "UTC";
	}
}

interface OnboardingStepWorkingHoursProps {
	initialTimezone: string | null;
	initialWorkingDays: number[];
	initialWorkingHoursStart: string | null;
	initialWorkingHoursEnd: string | null;
	onBack: () => void;
	onCompleted: () => void;
}

export function OnboardingStepWorkingHours({
	initialTimezone,
	initialWorkingDays,
	initialWorkingHoursStart,
	initialWorkingHoursEnd,
	onBack,
	onCompleted,
}: OnboardingStepWorkingHoursProps) {
	const t = useTranslations();
	const updatePreferences = useUpdatePreferencesMutation();
	const [timezone, setTimezone] = useState(
		initialTimezone ?? detectTimezone(),
	);
	const [workingDays, setWorkingDays] = useState<Set<number>>(
		new Set(
			initialWorkingDays.length > 0
				? initialWorkingDays
				: [1, 2, 3, 4, 5],
		),
	);
	const [start, setStart] = useState(initialWorkingHoursStart ?? "09:00");
	const [end, setEnd] = useState(initialWorkingHoursEnd ?? "17:00");

	const toggleDay = (day: number) => {
		setWorkingDays((prev) => {
			const next = new Set(prev);
			if (next.has(day)) {
				next.delete(day);
			} else {
				next.add(day);
			}
			return next;
		});
	};

	const onContinue = async () => {
		try {
			await updatePreferences.mutateAsync({
				timezone,
				workingDays: Array.from(workingDays).sort(),
				workingHoursStart: start,
				workingHoursEnd: end,
			});
			onCompleted();
		} catch {
			// surfaced via updatePreferences.isError below
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.workingHours.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.workingHours.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.workingHours.description")}
			</p>

			<div className="mt-8 flex flex-col gap-6">
				<FormItem>
					<FormLabel>
						{t("onboarding.workingHours.timezone")}
					</FormLabel>
					<Input
						value={timezone}
						onChange={(e) => setTimezone(e.target.value)}
					/>
					<FormDescription>
						{t("onboarding.workingHours.timezoneDescription")}
					</FormDescription>
				</FormItem>

				<FormItem>
					<FormLabel>{t("onboarding.workingHours.days")}</FormLabel>
					<div className="mt-1 flex flex-wrap gap-2">
						{DAYS.map((day) => {
							const isSelected = workingDays.has(day);
							return (
								<button
									key={day}
									type="button"
									onClick={() => toggleDay(day)}
									className={cn(
										"rounded-full border px-3.5 py-1.5 font-medium text-xs transition-colors",
										isSelected
											? "border-primary bg-primary text-primary-foreground"
											: "border-border bg-card text-foreground/70 hover:bg-muted",
									)}
								>
									{t(
										`onboarding.workingHours.dayShort.${day}`,
									)}
								</button>
							);
						})}
					</div>
				</FormItem>

				<div className="flex items-end gap-4">
					<FormItem className="flex-1">
						<FormLabel>
							{t("onboarding.workingHours.start")}
						</FormLabel>
						<Input
							type="time"
							value={start}
							onChange={(e) => setStart(e.target.value)}
						/>
					</FormItem>
					<FormItem className="flex-1">
						<FormLabel>
							{t("onboarding.workingHours.end")}
						</FormLabel>
						<Input
							type="time"
							value={end}
							onChange={(e) => setEnd(e.target.value)}
						/>
					</FormItem>
				</div>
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
					disabled={workingDays.size === 0}
					loading={updatePreferences.isPending}
				>
					{t("onboarding.saveAndContinue")}
					<ArrowRightIcon className="ml-2 size-4" />
				</Button>
			</div>
		</div>
	);
}
