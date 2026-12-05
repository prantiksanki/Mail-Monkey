import { getSignedUploadUrl, getSignedUrl } from "@repo/storage";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Profile pictures go to the provider STORAGE_PROVIDER names. Signing is done
 * locally, so these run without network access or real credentials.
 */
describe("storage provider", () => {
	afterEach(() => vi.unstubAllEnvs());

	it("uses AWS S3 (virtual-hosted, region endpoint) when STORAGE_PROVIDER=s3", async () => {
		vi.stubEnv("STORAGE_PROVIDER", "s3");
		vi.stubEnv("S3_REGION", "ap-south-1");
		vi.stubEnv("S3_ENDPOINT", "");
		vi.stubEnv("S3_ACCESS_KEY_ID", "AKIAEXAMPLEEXAMPLE00");
		vi.stubEnv("S3_SECRET_ACCESS_KEY", "example-secret-not-real");
		vi.stubEnv("S3_AVATARS_BUCKET", "mailmonkey-avatars-example");

		const upload = new URL(
			await getSignedUploadUrl("user-1.png", { bucket: "avatars" }),
		);
		expect(upload.host).toBe(
			"mailmonkey-avatars-example.s3.ap-south-1.amazonaws.com",
		);
		expect(upload.pathname).toBe("/user-1.png");
		// Only the host is signed, so image/png and the picked file's type
		// (and the legacy x-ms-blob-type header) are all accepted.
		expect(upload.searchParams.get("X-Amz-SignedHeaders")).toBe("host");
		expect(upload.searchParams.get("X-Amz-Expires")).toBe("60");

		const read = new URL(
			await getSignedUrl("user-1.png", { bucket: "avatars" }),
		);
		expect(read.searchParams.get("response-content-type")).toBe(
			"image/jpeg",
		);
		expect(read.searchParams.get("response-content-disposition")).toBe(
			"inline",
		);
		expect(read.searchParams.get("X-Amz-Expires")).toBe("3600");
	});

	it("keeps Azure as the default provider", async () => {
		vi.stubEnv("STORAGE_PROVIDER", "");
		vi.stubEnv("AZURE_STORAGE_ACCOUNT", "");
		await expect(
			getSignedUploadUrl("user-1.png", { bucket: "avatars" }),
		).rejects.toThrow("Could not get signed upload url");
	});
});
