import { ORPCError } from "@orpc/client";
import { logger } from "@repo/logs";
import { getSignedUploadUrl } from "@repo/storage";

const KEPT = "Your current picture is kept.";

/**
 * Stores a profile PNG in the private avatars bucket under the user's id
 * (the same key an uploaded photo uses) and returns the `image` value to save
 * on the user — the `?v=` suffix busts caches in every app.
 *
 * Every failure becomes a clear ORPCError (and a log line saying which step
 * failed) instead of a bare "Internal server error".
 */
export async function uploadAvatarPng(
	userId: string,
	png: Buffer,
): Promise<string> {
	const path = `${userId}.png`;

	let url: string;
	try {
		url = await getSignedUploadUrl(path, { bucket: "avatars" });
	} catch (error) {
		// Usually storage settings missing (see STORAGE_PROVIDER in
		// .env.local.example); the provider logs which variable.
		logger.error("[avatar] could not create a storage upload URL", {
			userId,
			provider: process.env.STORAGE_PROVIDER || "azure",
			error: error instanceof Error ? error.message : String(error),
		});
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: `Profile picture storage isn't available on the server right now. ${KEPT}`,
		});
	}

	let res: Response;
	try {
		res = await fetch(url, {
			method: "PUT",
			headers: {
				"Content-Type": "image/png",
				// Required by Azure Blob Storage SAS uploads; ignored by S3.
				"x-ms-blob-type": "BlockBlob",
			},
			body: new Uint8Array(png),
		});
	} catch (error) {
		logger.error("[avatar] storage upload request failed", {
			userId,
			error: error instanceof Error ? error.message : String(error),
		});
		throw new ORPCError("SERVICE_UNAVAILABLE", {
			message: `Could not reach picture storage. ${KEPT}`,
		});
	}
	if (!res.ok) {
		logger.error("[avatar] storage upload failed", {
			userId,
			status: res.status,
		});
		throw new ORPCError("INTERNAL_SERVER_ERROR", {
			message: `Could not save the avatar. ${KEPT}`,
		});
	}
	return `${path}?v=${Date.now()}`;
}
