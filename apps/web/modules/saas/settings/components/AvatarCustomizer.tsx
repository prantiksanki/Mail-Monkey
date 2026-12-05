"use client";

import { cn } from "@repo/ui";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Switch } from "@repo/ui/components/switch";
import { useSession } from "@saas/auth/hooks/use-session";
import { UserAvatar } from "@shared/components/UserAvatar";
import { orpc } from "@shared/lib/orpc-query-utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
	DicesIcon,
	FlipHorizontalIcon,
	Loader2Icon,
	SparklesIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

interface AvatarConfig {
	style:
		| "lorelei"
		| "notionists"
		| "open-peeps"
		| "thumbs"
		| "pixel-art"
		| "shapes";
	seed: string;
	backgroundColor: string;
	backgroundColor2?: string;
	radius: number;
	flip: boolean;
}

/**
 * Profile → Customize avatar. Generated avatars represent the signed-in user
 * only; contacts and senders keep their own photos and initials.
 */
export function AvatarCustomizer() {
	const { user, reloadSession } = useSession();
	const options = useQuery(orpc.users.avatar.options.queryOptions());
	const [config, setConfig] = useState<AvatarConfig | null>(null);
	const [debounced, setDebounced] = useState<AvatarConfig | null>(null);
	const [description, setDescription] = useState("");
	const [aiPreview, setAiPreview] = useState<string | null>(null);

	useEffect(() => {
		if (options.data && !config) {
			setConfig(options.data.initial as AvatarConfig);
		}
	}, [options.data, config]);

	// Preview after the user stops clicking (each preview is a server call).
	useEffect(() => {
		const timer = setTimeout(() => setDebounced(config), 350);
		return () => clearTimeout(timer);
	}, [config]);

	const preview = useQuery({
		...orpc.users.avatar.preview.queryOptions({
			input: debounced as AvatarConfig,
		}),
		enabled: !!debounced && !aiPreview,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});

	const save = useMutation(
		orpc.users.avatar.save.mutationOptions({
			onSuccess: async () => {
				toast.success("Avatar saved");
				await reloadSession();
				await options.refetch();
			},
			onError: (e) =>
				toast.error(e.message || "Could not save the avatar"),
		}),
	);
	const remove = useMutation(
		orpc.users.avatar.remove.mutationOptions({
			onSuccess: async () => {
				toast.success("Profile picture removed");
				await reloadSession();
			},
		}),
	);
	const ai = useMutation(
		orpc.users.avatar.ai.mutationOptions({
			onSuccess: (result) => {
				setConfig(result.config as AvatarConfig);
				setAiPreview(result.dataUrl);
			},
			onError: (e) => toast.error(e.message || "AI suggestion failed"),
		}),
	);

	function update(patch: Partial<AvatarConfig>) {
		setAiPreview(null);
		setConfig((c) => (c ? { ...c, ...patch } : c));
	}

	if (options.isLoading || !config) {
		return (
			<div className="flex justify-center py-16">
				<Loader2Icon className="size-6 animate-spin text-muted-foreground" />
			</div>
		);
	}
	if (options.error || !options.data) {
		return (
			<p className="py-8 text-center text-muted-foreground text-sm">
				Avatar options could not be loaded.
			</p>
		);
	}

	const shown = aiPreview ?? preview.data?.dataUrl;
	const busy = save.isPending || remove.isPending;

	return (
		<div className="flex flex-col gap-6 md:flex-row md:items-start">
			<div className="flex flex-col items-center gap-3 md:w-56">
				<div
					className={cn(
						"relative flex size-40 items-center justify-center overflow-hidden bg-muted",
						config.radius >= 50 ? "rounded-full" : "rounded-xl",
					)}
				>
					{shown ? (
						// biome-ignore lint/performance/noImgElement: data-URL preview
						<img
							src={shown}
							alt="Avatar preview"
							className="size-full"
						/>
					) : null}
					{(preview.isFetching || ai.isPending) && (
						<Loader2Icon className="absolute size-6 animate-spin text-muted-foreground" />
					)}
				</div>
				{preview.error && !aiPreview && (
					<p className="text-center text-destructive text-xs">
						{preview.error.message}
					</p>
				)}
				<div className="flex items-center gap-2 text-muted-foreground text-xs">
					Current:
					<UserAvatar
						name={user?.name ?? ""}
						avatarUrl={user?.image}
						className="size-8"
					/>
				</div>
				<Button
					className="w-full"
					disabled={busy || !shown}
					onClick={() => save.mutate(config)}
				>
					{save.isPending ? "Saving…" : "Save avatar"}
				</Button>
				{user?.image && (
					<Button
						variant="ghost"
						size="sm"
						disabled={busy}
						onClick={() => remove.mutate({})}
					>
						Use initials instead
					</Button>
				)}
			</div>

			<div className="flex flex-1 flex-col gap-5">
				<section className="flex flex-col gap-2">
					<h3 className="font-medium text-sm">Style</h3>
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
						{options.data.styles.map((s) => (
							<button
								key={s.id}
								type="button"
								onClick={() =>
									update({
										style: s.id as AvatarConfig["style"],
									})
								}
								className={cn(
									"rounded-lg border px-3 py-2 text-left text-sm",
									config.style === s.id
										? "border-primary bg-primary/10"
										: "hover:bg-muted",
								)}
							>
								{s.label}
							</button>
						))}
					</div>
					<Button
						variant="outline"
						size="sm"
						className="self-start"
						onClick={() =>
							update({
								seed: Math.random().toString(36).slice(2, 12),
							})
						}
					>
						<DicesIcon className="mr-1.5 size-4" /> Shuffle
					</Button>
				</section>

				<section className="flex flex-col gap-2">
					<h3 className="font-medium text-sm">Background</h3>
					<div className="flex flex-wrap gap-2">
						{options.data.backgrounds.map((hex) => (
							<button
								key={hex}
								type="button"
								aria-label={`Background #${hex}`}
								onClick={() => update({ backgroundColor: hex })}
								className={cn(
									"size-8 rounded-full border-2",
									config.backgroundColor === hex
										? "border-primary"
										: "border-transparent",
								)}
								style={{ backgroundColor: `#${hex}` }}
							/>
						))}
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<span className="text-muted-foreground text-xs">
							Gradient with:
						</span>
						<button
							type="button"
							onClick={() =>
								update({ backgroundColor2: undefined })
							}
							className={cn(
								"rounded-full border px-2 py-0.5 text-xs",
								!config.backgroundColor2 && "border-primary",
							)}
						>
							None
						</button>
						{options.data.backgrounds.map((hex) => (
							<button
								key={hex}
								type="button"
								aria-label={`Gradient #${hex}`}
								onClick={() =>
									update({ backgroundColor2: hex })
								}
								className={cn(
									"size-6 rounded-full border-2",
									config.backgroundColor2 === hex
										? "border-primary"
										: "border-transparent",
								)}
								style={{ backgroundColor: `#${hex}` }}
							/>
						))}
					</div>
				</section>

				<section className="flex flex-wrap items-center gap-6">
					<div className="flex items-center gap-2 text-sm">
						<Switch
							checked={config.radius >= 50}
							onCheckedChange={(v) =>
								update({ radius: v ? 50 : 0 })
							}
						/>
						Round
					</div>
					<div className="flex items-center gap-2 text-sm">
						<Switch
							checked={config.flip}
							onCheckedChange={(v) => update({ flip: v })}
						/>
						<FlipHorizontalIcon className="size-4" /> Mirror
					</div>
				</section>

				<section className="flex flex-col gap-2 rounded-lg border p-3">
					<h3 className="flex items-center gap-1.5 font-medium text-sm">
						<SparklesIcon className="size-4" /> Describe it to AI
					</h3>
					<form
						className="flex gap-2"
						onSubmit={(e) => {
							e.preventDefault();
							if (description.trim().length >= 3) {
								ai.mutate({ description });
							}
						}}
					>
						<Input
							value={description}
							maxLength={300}
							placeholder="e.g. retro pixel character on a sunset background"
							onChange={(e) => setDescription(e.target.value)}
						/>
						<Button
							type="submit"
							variant="secondary"
							disabled={
								ai.isPending || description.trim().length < 3
							}
						>
							{ai.isPending ? "Thinking…" : "Generate"}
						</Button>
					</form>
					<p className="text-muted-foreground text-xs">
						AI picks a style and colours; no photo of you is used or
						uploaded.
					</p>
				</section>
			</div>
		</div>
	);
}
