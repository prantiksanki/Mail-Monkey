import type { GetSignedUploadUrlHandler, GetSignedUrlHander } from "../types";
import * as azure from "./azure";
import * as s3 from "./s3";

/**
 * STORAGE_PROVIDER picks where files live: "s3" (AWS S3 or any
 * S3-compatible store) or "azure" (Azure Blob Storage, the default).
 */
function provider() {
	return process.env.STORAGE_PROVIDER?.trim().toLowerCase() === "s3"
		? s3
		: azure;
}

export const getSignedUploadUrl: GetSignedUploadUrlHandler = (path, options) =>
	provider().getSignedUploadUrl(path, options);

export const getSignedUrl: GetSignedUrlHander = (path, options) =>
	provider().getSignedUrl(path, options);
