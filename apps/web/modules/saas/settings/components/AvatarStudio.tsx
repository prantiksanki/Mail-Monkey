"use client";

import { GROUPS } from "@repo/api/modules/users/lib/avatar-studio/catalog";
import {
	applySelection,
	CUSTOM_EXPRESSION,
	composeAvatarSvg,
	defaultSelections,
	normalizeSelections,
	randomSelections,
	type StudioField,
	type StudioSelections,
	studioCatalog,
} from "@repo/api/modules/users/lib/avatar-studio/compose";
import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Textarea } from "@repo/ui/components/textarea";
import { useSession } from "@saas/auth/hooks/use-session";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
	CheckIcon,
	DicesIcon,
	Loader2Icon,
	Redo2Icon,
	RotateCcwIcon,
	SparklesIcon,
	Undo2Icon,
	XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const CATALOG = studioCatalog();
const HISTORY_LIMIT = 50;

interface History {
	past: StudioSelections[];
	present: StudioSelections;
	future: StudioSelections[];
}

interface AiSuggestion {
	selections: StudioSelections;
	changed: string[];
	unsupported: string[];
}

/**
 * Profile → Avatar Studio. Everything is drawn in the browser from the
 * catalog, so picking options never makes a request; the server renders and
 * stores the PNG only when the user saves.
 */
export function AvatarStudio() {
	const router = useRouter();
	const { reloadSession } = useSession();
	const studio = useQuery(orpc.users.avatar.studio.get.queryOptions());
	const [saved, setSaved] = useState<StudioSelections | null>(null);
	const [history, setHistory] = useState<History | null>(null);
	const [group, setGroup] = useState<string>(GROUPS[0].id);
	const [description, setDescription] = useState("");
	const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);

	useEffect(() => {
		if (studio.data && !history) {
			const initial = normalizeSelections(studio.data.initial);
			setSaved(initial);
			setHistory({ past: [], present: initial, future: [] });
		}
	}, [studio.data, history]);

	const commit = useCallback((next: StudioSelections) => {
		setSuggestion(null);
		setHistory((h) =>
			h && !sameSelections(h.present, next)
				? {
						past: [...h.past, h.present].slice(-HISTORY_LIMIT),
						present: next,
						future: [],
					}
				: h,
		);
	}, []);

	const undo = useCallback(() => {
		setSuggestion(null);
		setHistory((h) =>
			h?.past.length
				? {
						past: h.past.slice(0, -1),
						present: h.past[h.past.length - 1],
						future: [h.present, ...h.future],
					}
				: h,
		);
	}, []);

	const redo = useCallback(() => {
		setSuggestion(null);
		setHistory((h) =>
			h?.future.length
				? {
						past: [...h.past, h.present],
						present: h.future[0],
						future: h.future.slice(1),
					}
				: h,
		);
	}, []);

	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			const target = event.target as HTMLElement | null;
			if (
				!(event.ctrlKey || event.metaKey) ||
				target?.closest("input, textarea")
			) {
				return;
			}
			const key = event.key.toLowerCase();
			if (key === "z" && !event.shiftKey) {
				event.preventDefault();
				undo();
			} else if (key === "y" || (key === "z" && event.shiftKey)) {
				event.preventDefault();
				redo();
			}
		}
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [undo, redo]);

	const save = useMutation(
		orpc.users.avatar.studio.save.mutationOptions({
			onSuccess: async (result) => {
				const next = normalizeSelections(result.selections);
				setSaved(next);
				toast.success("Avatar saved");
				await reloadSession();
			},
			onError: (e) =>
				toast.error(e.message || "Could not save the avatar"),
		}),
	);

	const ai = useMutation(
		orpc.users.avatar.studio.ai.mutationOptions({
			onSuccess: (result) => {
				const selections = normalizeSelections(result.selections);
				if (!result.changed.length) {
					toast.info(
						result.unsupported.length
							? "None of that can be drawn yet — see the notes below."
							: "Nothing to change for that description.",
					);
				}
				setSuggestion({
					selections,
					changed: result.changed,
					unsupported: result.unsupported,
				});
			},
			onError: (e) => toast.error(e.message || "AI suggestion failed"),
		}),
	);

	const present = history?.present ?? null;
	const shown = suggestion?.selections ?? present;
	const previewSrc = useMemo(
		() => (shown ? svgDataUri(composeAvatarSvg(shown, { size: 320 })) : ""),
		[shown],
	);
	const isDirty = !!present && !!saved && !sameSelections(present, saved);
	const fields = useMemo(
		() =>
			(CATALOG.fields as StudioField[]).filter((f) => f.group === group),
		[group],
	);

	if (studio.isPending || !present) {
		return (
			<div className="flex justify-center py-16">
				<Loader2Icon className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}
	if (studio.isError) {
		return (
			<p className="py-8 text-center text-muted-foreground text-sm">
				Could not load Avatar Studio. Try again later.
			</p>
		);
	}

	return (
		<div className="flex flex-col gap-6 lg:flex-row lg:items-start">
			<div className="flex flex-col items-center gap-3 lg:sticky lg:top-4 lg:w-80">
				<div className="relative overflow-hidden rounded-3xl border bg-muted shadow-sm">
					{/* biome-ignore lint/performance/noImgElement: local SVG data URI, no optimization possible */}
					<img
						src={previewSrc}
						alt="Avatar preview"
						width={320}
						height={320}
						className="size-64 sm:size-80"
					/>
					{suggestion && (
						<span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 font-medium text-primary-foreground text-xs">
							AI suggestion
						</span>
					)}
				</div>

				<div className="flex flex-wrap justify-center gap-2">
					<Button
						variant="outline"
						size="icon"
						onClick={undo}
						disabled={!history?.past.length}
						aria-label="Undo"
						title="Undo (Ctrl+Z)"
					>
						<Undo2Icon className="size-4" />
					</Button>
					<Button
						variant="outline"
						size="icon"
						onClick={redo}
						disabled={!history?.future.length}
						aria-label="Redo"
						title="Redo (Ctrl+Shift+Z)"
					>
						<Redo2Icon className="size-4" />
					</Button>
					<Button
						variant="outline"
						onClick={() => commit(randomSelections())}
					>
						<DicesIcon className="mr-1.5 size-4" /> Randomize
					</Button>
					<Button
						variant="outline"
						onClick={() => commit(defaultSelections())}
						title="Back to the default look"
					>
						<RotateCcwIcon className="mr-1.5 size-4" /> Reset
					</Button>
				</div>

				<div className="flex w-full gap-2">
					<Button
						variant="ghost"
						className="flex-1"
						onClick={() => {
							if (saved && isDirty) {
								commit(saved);
							}
							router.push("/app/settings/avatar");
						}}
					>
						Cancel
					</Button>
					<Button
						className="flex-1"
						disabled={save.isPending || !!suggestion}
						onClick={() => save.mutate({ selections: present })}
					>
						{save.isPending ? (
							<Loader2Icon className="mr-1.5 size-4 animate-spin" />
						) : (
							<CheckIcon className="mr-1.5 size-4" />
						)}
						Save avatar
					</Button>
				</div>
				<p className="text-center text-muted-foreground text-xs">
					{suggestion
						? "Apply or discard the AI suggestion first."
						: isDirty
							? "Unsaved changes."
							: studio.data?.active === "studio"
								? "This is your profile picture."
								: "Saving replaces your current profile picture. You can switch back any time."}
				</p>
				<Link
					href="/app/settings/avatar"
					className="text-primary text-xs hover:underline"
				>
					Upload a photo or use the classic generator →
				</Link>
			</div>

			<div className="flex min-w-0 flex-1 flex-col gap-5">
				<AiDescribe
					description={description}
					onDescriptionChange={setDescription}
					isPending={ai.isPending}
					suggestion={suggestion}
					onSubmit={() =>
						ai.mutate({ description, current: present })
					}
					onApply={() => suggestion && commit(suggestion.selections)}
					onDiscard={() => setSuggestion(null)}
				/>

				<div
					role="tablist"
					aria-label="Avatar categories"
					className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1"
				>
					{GROUPS.map((g) => (
						<button
							key={g.id}
							type="button"
							role="tab"
							aria-selected={group === g.id}
							onClick={() => setGroup(g.id)}
							className={cn(
								"shrink-0 rounded-full border px-3 py-1.5 font-medium text-sm transition-colors",
								group === g.id
									? "border-primary bg-primary text-primary-foreground"
									: "hover:bg-muted",
							)}
						>
							{g.label}
						</button>
					))}
				</div>

				<div role="tabpanel" className="flex flex-col gap-5">
					{fields.map((field) => (
						<FieldPicker
							key={field.id}
							field={field}
							selections={shown ?? present}
							onSelect={(optionId) =>
								commit(
									applySelection(present, field.id, optionId),
								)
							}
						/>
					))}
				</div>
			</div>
		</div>
	);
}

function FieldPicker({
	field,
	selections,
	onSelect,
}: {
	field: StudioField;
	selections: StudioSelections;
	onSelect: (optionId: string) => void;
}) {
	// Thumbnails: the current avatar with this option swapped in, cropped to
	// the part that changes. Pure string work, recomputed only on change.
	const thumbs = useMemo(
		() =>
			field.kind === "color"
				? null
				: field.options.map((o) =>
						svgDataUri(
							composeAvatarSvg(
								applySelection(selections, field.id, o.id),
								{ viewBox: field.focus, size: 72 },
							),
						),
					),
		[field, selections],
	);
	const current = selections[field.id];

	return (
		<section className="flex flex-col gap-2">
			<h3 className="font-medium text-sm">
				{field.label}
				{field.kind === "preset" && current === CUSTOM_EXPRESSION && (
					<span className="ml-2 font-normal text-muted-foreground text-xs">
						Custom
					</span>
				)}
			</h3>
			<fieldset
				aria-label={field.label}
				className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pt-1 pb-2"
			>
				{field.options.map((option, i) => {
					const isSelected = option.id === current;
					return (
						<button
							key={option.id}
							type="button"
							aria-pressed={isSelected}
							title={option.label}
							onClick={() => onSelect(option.id)}
							className={cn(
								"relative shrink-0 snap-start rounded-xl border-2 transition",
								isSelected
									? "border-primary ring-2 ring-primary/30"
									: "border-transparent hover:border-muted-foreground/30",
								thumbs
									? "flex w-[76px] flex-col items-center gap-1 p-0.5"
									: "p-0.5",
							)}
						>
							{thumbs ? (
								<>
									{/* biome-ignore lint/performance/noImgElement: local SVG data URI */}
									<img
										src={thumbs[i]}
										alt=""
										width={72}
										height={72}
										loading="lazy"
										className="size-[68px] rounded-lg bg-muted"
									/>
									<span className="w-full truncate px-0.5 text-center text-[11px] leading-tight">
										{option.label}
									</span>
								</>
							) : (
								<span
									className="block size-9 rounded-full border"
									style={{
										background: swatch(option.colors),
									}}
								/>
							)}
							{isSelected && (
								<span className="absolute -top-1.5 -right-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
									<CheckIcon className="size-3" />
								</span>
							)}
							{!thumbs && (
								<span className="sr-only">{option.label}</span>
							)}
						</button>
					);
				})}
			</fieldset>
		</section>
	);
}

function AiDescribe({
	description,
	onDescriptionChange,
	isPending,
	suggestion,
	onSubmit,
	onApply,
	onDiscard,
}: {
	description: string;
	onDescriptionChange: (value: string) => void;
	isPending: boolean;
	suggestion: AiSuggestion | null;
	onSubmit: () => void;
	onApply: () => void;
	onDiscard: () => void;
}) {
	return (
		<section className="flex flex-col gap-2 rounded-xl border p-3">
			<h3 className="flex items-center gap-1.5 font-medium text-sm">
				<SparklesIcon className="size-4" /> Describe it to AI
			</h3>
			<form
				className="flex flex-col gap-2 sm:flex-row"
				onSubmit={(e) => {
					e.preventDefault();
					if (description.trim().length >= 3) {
						onSubmit();
					}
				}}
			>
				<Textarea
					value={description}
					onChange={(e) => onDescriptionChange(e.target.value)}
					maxLength={400}
					rows={2}
					placeholder="e.g. a smiling monkey with curly black hair, round glasses and a blue hoodie"
					className="min-h-0 flex-1 resize-none"
				/>
				<Button
					type="submit"
					variant="secondary"
					disabled={isPending || description.trim().length < 3}
					className="sm:self-start"
				>
					{isPending && (
						<Loader2Icon className="mr-1.5 size-4 animate-spin" />
					)}
					Suggest
				</Button>
			</form>
			{suggestion && (
				<div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-2.5 text-sm">
					<p>
						{suggestion.changed.length
							? `Changes: ${suggestion.changed.join(", ")}.`
							: "No supported changes."}
					</p>
					{suggestion.unsupported.length > 0 && (
						<p className="text-muted-foreground text-xs">
							Can't draw yet: {suggestion.unsupported.join(", ")}.
						</p>
					)}
					<div className="flex gap-2">
						<Button
							size="sm"
							onClick={onApply}
							disabled={!suggestion.changed.length}
						>
							Apply
						</Button>
						<Button size="sm" variant="ghost" onClick={onDiscard}>
							<XIcon className="mr-1 size-4" /> Discard
						</Button>
					</div>
				</div>
			)}
		</section>
	);
}

function svgDataUri(svg: string): string {
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** A colour option's main colour (skin, hair, cloth…). */
function swatch(colors: Record<string, string> | undefined): string {
	return Object.values(colors ?? {})[0] ?? "transparent";
}

function sameSelections(a: StudioSelections, b: StudioSelections): boolean {
	const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
	for (const key of keys) {
		if (a[key] !== b[key]) {
			return false;
		}
	}
	return true;
}
