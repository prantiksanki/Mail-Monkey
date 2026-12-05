import { ORPCError } from "@orpc/client";
import { logger } from "@repo/logs";
import { getSignedUploadUrl } from "@repo/storage";

/**
 * Stores a profile PNG in the private avatars bucket under the user's id
 * (the same key an uploaded photo uses) and returns the `image` value to save
 * on the user — the `?v=` suffix busts caches in every app.
 */
export async function uploadAvatarPng(
	userId: string,
	png: Buffer,
): Promise<string> {
	const path = `${userId}.png`;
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
	if (!res.ok) {
		logger.error("[avatar] storage upload failed", {
			userId,
			status: res.status,
		});
		throw new ORPCError("INTERNAL_SERVER_ERROR", {
			message: "Could not save the avatar. Your current picture is kept.",
		});
	}
	return `${path}?v=${Date.now()}`;
}
