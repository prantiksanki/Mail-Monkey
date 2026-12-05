import { ORPCError } from "@orpc/client";
import { generateWithSarvam } from "@repo/ai";
import { getUserById, updateUser } from "@repo/database";
import { logger } from "@repo/logs";
import { getSignedUploadUrl } from "@repo/storage";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";
import {
	type AiAvatarChoice,
	AVATAR_AI_SYSTEM_PROMPT,
	AVATAR_BACKGROUNDS,
	AVATAR_STYLES,
	type AvatarConfig,
	aiChoiceSchema,
	avatarConfigSchema,
	coerceAiChoice,
	defaultAvatarConfig,
	dicebearUrl,
	randomSeed,
} from "../lib/avatar-styles";

const MAX_PNG_BYTES = 1024 * 1024;

/** Fetches the rendered PNG from DiceBear (fails cleanly if unreachable). */
async function renderAvatarPng(config: AvatarConfig): Promise<Buffer> {
	let res: Response;
	try {
		res = await fetch(dicebearUrl(config), {
			signal: AbortSignal.timeout(10_000),
		});
	} catch {
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: "The avatar service is unreachable. Try again later.",
		});
	}
	const type = res.headers.get("content-type") ?? "";
	if (!res.ok || !type.startsWith("image/png")) {
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: "The avatar service returned an error. Try again later.",
		});
	}
	const bytes = Buffer.from(await res.arrayBuffer());
	if (bytes.length === 0 || bytes.length > MAX_PNG_BYTES) {
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: "The avatar service returned an unexpected image.",
		});
	}
	return bytes;
}

function storedConfig(raw: unknown): AvatarConfig | null {
	const parsed = avatarConfigSchema.safeParse(raw);
	return parsed.success ? parsed.data : null;
}

/** Styles, colours and the user's saved avatar settings. */
export const avatarOptions = protectedProcedure
	.route({
		method: "GET",
		path: "/users/avatar/options",
		tags: ["Users"],
		summary: "Avatar styles and the saved avatar settings",
	})
	.handler(async ({ context: { user } }) => {
		const fresh = await getUserById(user.id);
		const saved = storedConfig(fresh?.avatarConfig);
		return {
			styles: AVATAR_STYLES.map((s) => ({ ...s })),
			backgrounds: [...AVATAR_BACKGROUNDS],
			saved,
			initial: saved ?? defaultAvatarConfig(),
			image: fresh?.image ?? null,
		};
	});

/** PNG preview as a data URL (nothing is saved). */
export const avatarPreview = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar/preview",
		tags: ["Users"],
		summary: "Preview a generated avatar",
	})
	.use(userExpensiveLimiter)
	.input(avatarConfigSchema)
	.handler(async ({ input }) => {
		const png = await renderAvatarPng(input);
		return { dataUrl: `data:image/png;base64,${png.toString("base64")}` };
	});

/**
 * Renders the avatar, stores it in the private avatars bucket (same key as
 * an uploaded photo) and makes it the profile picture.
 */
export const saveAvatar = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar",
		tags: ["Users"],
		summary: "Save a generated avatar as the profile picture",
	})
	.use(userExpensiveLimiter)
	.input(avatarConfigSchema)
	.handler(async ({ input, context: { user } }) => {
		const png = await renderAvatarPng(input);
		const path = `${user.id}.png`;
		const url = await getSignedUploadUrl(path, { bucket: "avatars" });
		const res = await fetch(url, {
			method: "PUT",
			headers: {
				"Content-Type": "image/png",
				// Required by Azure Blob Storage SAS uploads; ignored by S3.
				"x-ms-blob-type": "BlockBlob",
			},
			body: new Uint8Array(png),
		});
		const stored = res.ok;
		if (!stored) {
			logger.error("[avatar] storage upload failed", { userId: user.id });
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message:
					"Could not save the avatar. Your current picture is kept.",
			});
		}
		const image = `${path}?v=${Date.now()}`;
		await updateUser({ id: user.id, image, avatarConfig: input });
		return { image, config: input };
	});

/** Back to initials (the generated settings are kept for later). */
export const removeAvatar = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar/remove",
		tags: ["Users"],
		summary: "Remove the profile picture",
	})
	.handler(async ({ context: { user } }) => {
		await updateUser({ id: user.id, image: null });
		return { success: true };
	});

/**
 * "AI avatar": turns a short description into avatar settings with the
 * existing Sarvam model, then renders a preview. No image-generation API is
 * used (no extra cost, and no photo or personal data leaves the server).
 */
export const aiAvatar = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar/ai",
		tags: ["Users"],
		summary: "Suggest an avatar from a description",
	})
	.use(userExpensiveLimiter)
	.input(z.object({ description: z.string().trim().min(3).max(300) }))
	.handler(async ({ input }) => {
		let choice: AiAvatarChoice;
		try {
			choice = await generateWithSarvam({
				schema: aiChoiceSchema,
				temperature: 0.7,
				system: AVATAR_AI_SYSTEM_PROMPT,
				prompt: `Description: """${input.description}"""`,
			});
		} catch (error) {
			logger.warn("[avatar] AI suggestion failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message:
					"AI suggestions are unavailable. Pick a style instead.",
			});
		}
		const config = coerceAiChoice(choice, randomSeed());
		const png = await renderAvatarPng(config);
		return {
			config,
			dataUrl: `data:image/png;base64,${png.toString("base64")}`,
		};
	});
