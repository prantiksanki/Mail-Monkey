import { ORPCError } from "@orpc/client";
import { generateWithSarvam } from "@repo/ai";
import { getUserById, updateUser } from "@repo/database";
import { logger } from "@repo/logs";
import { z } from "zod";
import { userExpensiveLimiter } from "../../../orpc/middleware/rate-limit-user";
import { protectedProcedure } from "../../../orpc/procedures";
import {
	readAvatarSettings,
	writeAvatarSettings,
} from "../lib/avatar-settings";
import {
	applyStudioAiChoice,
	STUDIO_AI_SYSTEM_PROMPT,
	studioAiSchema,
} from "../lib/avatar-studio/ai";
import {
	defaultSelections,
	normalizeSelections,
	studioCatalog,
	studioConfigSchema,
} from "../lib/avatar-studio/compose";
import { renderStudioPng } from "../lib/avatar-studio/render";
import { uploadAvatarPng } from "../lib/avatar-upload";

/**
 * Everything the editor needs: the art catalog (so previews render on the
 * device with no further requests) and the user's saved studio settings.
 */
export const avatarStudio = protectedProcedure
	.route({
		method: "GET",
		path: "/users/avatar/studio",
		tags: ["Users"],
		summary: "Avatar Studio catalog and saved settings",
	})
	.handler(async ({ context: { user } }) => {
		const fresh = await getUserById(user.id);
		const settings = readAvatarSettings(fresh?.avatarConfig);
		return {
			catalog: studioCatalog(),
			saved: settings.studio,
			initial: settings.studio ?? defaultSelections(),
			active: settings.active,
			image: fresh?.image ?? null,
		};
	});

/**
 * Saves the avatar: the server draws it from the selections (no image is
 * accepted from the client), stores the PNG where profile pictures live and
 * keeps the selections so the avatar can be edited later.
 */
export const saveAvatarStudio = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar/studio",
		tags: ["Users"],
		summary: "Save an Avatar Studio avatar as the profile picture",
	})
	.use(userExpensiveLimiter)
	.input(z.object({ selections: studioConfigSchema }))
	.handler(async ({ input, context: { user } }) => {
		const selections = normalizeSelections(input.selections);
		let png: Buffer;
		try {
			png = await renderStudioPng(selections);
		} catch (error) {
			logger.error("[avatar-studio] render failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("INTERNAL_SERVER_ERROR", {
				message:
					"Could not draw the avatar. Your current picture is kept.",
			});
		}
		const image = await uploadAvatarPng(user.id, png);
		const previous = (await getUserById(user.id))?.avatarConfig;
		await updateUser({
			id: user.id,
			image,
			avatarConfig: writeAvatarSettings(previous, {
				active: "studio",
				studio: selections,
			}),
		});
		return { image, selections };
	});

/**
 * "Describe it to AI": Sarvam maps a description onto catalog options. The
 * result is only a suggestion — the user sees it in the editor and saves it
 * themselves. Anything that couldn't be drawn is listed in `unsupported`.
 */
export const aiAvatarStudio = protectedProcedure
	.route({
		method: "POST",
		path: "/users/avatar/studio/ai",
		tags: ["Users"],
		summary: "Suggest Avatar Studio selections from a description",
	})
	.use(userExpensiveLimiter)
	.input(
		z.object({
			description: z.string().trim().min(3).max(400),
			current: studioConfigSchema.optional(),
		}),
	)
	.handler(async ({ input }) => {
		let choice: z.infer<typeof studioAiSchema>;
		try {
			choice = await generateWithSarvam({
				schema: studioAiSchema,
				temperature: 0.3,
				system: STUDIO_AI_SYSTEM_PROMPT,
				prompt: `Description: """${input.description}"""`,
			});
		} catch (error) {
			logger.warn("[avatar-studio] AI suggestion failed", {
				error: error instanceof Error ? error.message : String(error),
			});
			throw new ORPCError("SERVICE_UNAVAILABLE", {
				message:
					"AI suggestions are unavailable. Pick the options yourself.",
			});
		}
		return applyStudioAiChoice(
			normalizeSelections(input.current ?? {}),
			choice,
		);
	});
