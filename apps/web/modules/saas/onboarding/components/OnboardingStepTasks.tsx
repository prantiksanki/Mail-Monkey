"use client";

import { cn } from "@repo/ui";
import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
	AlertTriangleIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	CalendarClockIcon,
	CheckIcon,
	InboxIcon,
	ListChecksIcon,
	ReplyIcon,
	SparklesIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useUpdatePreferencesMutation } from "../lib/preferences-api";

const TASKS = [
	"INBOX",
	"SUMMARIES",
	"REPLIES",
	"SCHEDULING",
	"FOLLOW_UPS",
] as const;
type Task = (typeof TASKS)[number];

const TASK_ICON: Record<Task, typeof InboxIcon> = {
	INBOX: InboxIcon,
	SUMMARIES: SparklesIcon,
	REPLIES: ReplyIcon,
	SCHEDULING: CalendarClockIcon,
	FOLLOW_UPS: ListChecksIcon,
};

interface OnboardingStepTasksProps {
	initialTasks: Task[];
	onBack: () => void;
	onCompleted: (tasks: Task[]) => void;
}

export function OnboardingStepTasks({
	initialTasks,
	onBack,
	onCompleted,
}: OnboardingStepTasksProps) {
	const t = useTranslations();
	const updatePreferences = useUpdatePreferencesMutation();
	const [selected, setSelected] = useState<Set<Task>>(new Set(initialTasks));

	const toggle = (task: Task) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(task)) {
				next.delete(task);
			} else {
				next.add(task);
			}
			return next;
		});
	};

	const onContinue = async () => {
		const tasks = Array.from(selected);
		try {
			await updatePreferences.mutateAsync({ tasks });
			onCompleted(tasks);
		} catch {
			// surfaced via updatePreferences.isError below
		}
	};

	return (
		<div>
			<p className="font-mono text-foreground/50 text-xs uppercase tracking-wider">
				{t("onboarding.tasks.eyebrow")}
			</p>
			<h1 className="mt-3 text-balance font-serif font-normal text-4xl leading-[1.05] tracking-tight md:text-5xl">
				{t.rich("onboarding.tasks.heading", {
					accent: (chunks) => (
						<em className="italic text-primary">{chunks}</em>
					),
				})}
			</h1>
			<p className="mt-4 max-w-lg text-foreground/60">
				{t("onboarding.tasks.description")}
			</p>

			<div className="mt-8 grid gap-2.5">
				{TASKS.map((task) => {
					const isSelected = selected.has(task);
					const Icon = TASK_ICON[task];
					return (
						<button
							key={task}
							type="button"
							onClick={() => toggle(task)}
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
							<div className="min-w-0 flex-1">
								<p className="font-medium text-sm">
									{t(`onboarding.tasks.options.${task}.name`)}
								</p>
								<p className="mt-0.5 text-foreground/60 text-xs">
									{t(
										`onboarding.tasks.options.${task}.description`,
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
