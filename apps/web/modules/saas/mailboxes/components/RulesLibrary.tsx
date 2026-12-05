"use client";

import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { SparklesIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import {
	getConflictMessage,
	useAdvanceRuleBackfillMutation,
	useCreateRuleMutation,
	useRuleSuggestionsQuery,
	useStartRuleBackfillMutation,
} from "../lib/rules-api";
import type { RuleRowRule } from "./RuleRow";

interface RuleSuggestion {
	id: string;
	title: string;
	description: string;
	reason: string;
	estimatedMatches: number;
	confidence: "high" | "medium";
	category: string;
	rule: {
		name: string;
		enabled?: boolean;
		condition: RuleRowRule["condition"];
		actions: RuleRowRule["actions"];
	};
}

interface RulesLibraryProps {
	mailboxId: string;
	onEditSuggestion: (suggestion: {
		name: string;
		condition: RuleRowRule["condition"];
		actions: RuleRowRule["actions"];
	}) => void;
}

export function RulesLibrary({
	mailboxId,
	onEditSuggestion,
}: RulesLibraryProps) {
	const [addingId, setAddingId] = useState<string | null>(null);
	const [dismissedSuggestions, setDismissedSuggestions] = useState<string[]>(
		[],
	);

	const queryClient = useQueryClient();
	const createRule = useCreateRuleMutation();
	const startBackfill = useStartRuleBackfillMutation();
	const advanceBackfill = useAdvanceRuleBackfillMutation();
	const { data: suggestionsData, isLoading: suggestionsLoading } =
		useRuleSuggestionsQuery(mailboxId);

	const suggestions = useMemo(
		() =>
			((suggestionsData?.suggestions ?? []) as RuleSuggestion[]).filter(
				(s) => !dismissedSuggestions.includes(s.id),
			),
		[suggestionsData?.suggestions, dismissedSuggestions],
	);

	const runBackfill = async (
		ruleId: string,
		windowMonths: "1" | "3" | "6" | "12",
	) => {
		const { run: initialRun } = await startBackfill.mutateAsync({
			mailboxId,
			ruleId,
			windowMonths,
		});
		// Drive the backfill to completion so labels are actually applied in Gmail.
		// Max 50 emails / 25 per chunk = at most 2 advance calls.
		let currentRun = initialRun;
		while (
			currentRun.status === "pending" ||
			currentRun.status === "running"
		) {
			const { run: nextRun } = await advanceBackfill.mutateAsync({
				mailboxId,
				runId: currentRun.id,
			});
			if (!nextRun) {
				break;
			}
			currentRun = nextRun;
		}
		return currentRun;
	};

	const handleAcceptSuggestion = async (suggestion: RuleSuggestion) => {
		setAddingId(`suggestion-${suggestion.id}`);
		try {
			const created = await createRule.mutateAsync({
				mailboxId,
				data: {
					name: suggestion.rule.name,
					condition: suggestion.rule.condition,
					actions: suggestion.rule.actions,
					enabled: true,
				},
			});
			const completedRun = await runBackfill(created.rule.id, "6");
			const applied = completedRun.appliedCount ?? 0;
			queryClient.invalidateQueries({ queryKey: ["inbox", mailboxId] });
			setDismissedSuggestions((prev) => [...prev, suggestion.id]);
			toast.success(
				applied > 0
					? `"${suggestion.title}" added — labeled ${applied} existing email${applied === 1 ? "" : "s"}`
					: `"${suggestion.title}" rule added`,
			);
		} catch (error) {
			toast.error(getConflictMessage(error) ?? "Failed to add rule");
		} finally {
			setAddingId(null);
		}
	};

	return (
		<div className="space-y-10">
			<SuggestionsSection
				suggestions={suggestions}
				isLoading={suggestionsLoading}
				addingId={addingId}
				onAccept={handleAcceptSuggestion}
				onEdit={onEditSuggestion}
				onDismiss={(id) =>
					setDismissedSuggestions((prev) => [...prev, id])
				}
			/>
			{!suggestionsLoading && suggestions.length === 0 && (
				<p className="py-12 text-center text-foreground text-sm">
					No suggestions right now. Browse the Customized Rules tab
					for ready-made rules.
				</p>
			)}
		</div>
	);
}

interface SuggestionsSectionProps {
	suggestions: RuleSuggestion[];
	isLoading: boolean;
	addingId: string | null;
	onAccept: (suggestion: RuleSuggestion) => void;
	onEdit: (rule: {
		name: string;
		condition: RuleRowRule["condition"];
		actions: RuleRowRule["actions"];
	}) => void;
	onDismiss: (id: string) => void;
}

function SuggestionsSection({
	suggestions,
	isLoading,
	addingId,
	onAccept,
	onEdit,
	onDismiss,
}: SuggestionsSectionProps) {
	if (!isLoading && suggestions.length === 0) {
		return null;
	}

	return (
		<section>
			<div className="mb-4 flex items-center gap-3">
				<SparklesIcon className="size-5 text-primary" />
				<h2 className="font-serif font-bold text-2xl tracking-normal text-foreground">
					Suggested for you
				</h2>
				<span className="rounded-full bg-primary-soft px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary-deep">
					AI
				</span>
			</div>

			{isLoading ? (
				<div className="grid gap-3 lg:grid-cols-2">
					<Skeleton className="h-36 w-full rounded-2xl" />
					<Skeleton className="h-36 w-full rounded-2xl" />
				</div>
			) : (
				<div className="grid gap-3 lg:grid-cols-2">
					{suggestions.slice(0, 4).map((suggestion) => {
						const suggestionAddingId = `suggestion-${suggestion.id}`;
						const adding = addingId === suggestionAddingId;
						const disabled = !!addingId && !adding;

						return (
							<div
								key={suggestion.id}
								className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5"
							>
								<div className="flex items-start justify-between gap-3">
									<div>
										<p className="font-semibold text-sm text-foreground">
											{suggestion.title}
										</p>
										<p className="mt-0.5 text-foreground text-sm">
											{suggestion.description}
										</p>
									</div>
									<button
										type="button"
										onClick={() => onDismiss(suggestion.id)}
										className="shrink-0 text-foreground transition-colors hover:text-foreground"
										aria-label="Dismiss"
									>
										<XIcon className="size-4" />
									</button>
								</div>

								<p className="rounded-xl bg-muted/50 px-3 py-2 text-foreground text-xs leading-relaxed">
									{suggestion.reason}
									{suggestion.estimatedMatches > 0 && (
										<span className="ml-1 text-foreground">
											·{" "}
											{suggestion.estimatedMatches === 1
												? "~1 existing email"
												: `~${suggestion.estimatedMatches} existing emails`}
										</span>
									)}
								</p>

								<div className="flex items-center gap-2">
									<Button
										size="sm"
										variant="primary"
										onClick={() => onAccept(suggestion)}
										loading={adding}
										disabled={disabled}
									>
										{!adding && (
											<SparklesIcon className="size-4" />
										)}
										Accept
									</Button>
									<Button
										size="sm"
										variant="primary"
										disabled={disabled || adding}
										onClick={() => onEdit(suggestion.rule)}
									>
										Edit first
									</Button>
								</div>
							</div>
						);
					})}
				</div>
			)}
		</section>
	);
}
