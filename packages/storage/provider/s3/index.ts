import {
	GetObjectCommand,
	PutObjectCommand,
	S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl as getS3SignedUrl } from "@aws-sdk/s3-request-presigner";
import { logger } from "@repo/logs";
import { config } from "../../config";
import type {
	GetSignedUploadUrlHandler,
	GetSignedUrlHander,
} from "../../types";

let s3Client: S3Client | null = null;

/**
 * Works with AWS S3 and S3-compatible stores (MinIO, R2…):
 * - AWS S3: set S3_REGION (or rely on AWS_REGION). Leave S3_ENDPOINT unset.
 *   Credentials come from S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY if set,
 *   otherwise from the AWS default chain (e.g. the EC2 instance role), so
 *   no long-lived key has to be stored on the server.
 * - Other S3-compatible stores: set S3_ENDPOINT and the access keys.
 */
const getS3Client = () => {
	if (s3Client) {
		return s3Client;
	}

	const endpoint = process.env.S3_ENDPOINT || undefined;
	const region = process.env.S3_REGION || process.env.AWS_REGION;
	if (!region && !endpoint) {
		throw new Error("Missing env variable S3_REGION");
	}

	const accessKeyId = process.env.S3_ACCESS_KEY_ID;
	const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
	if (Boolean(accessKeyId) !== Boolean(secretAccessKey)) {
		throw new Error(
			"Set both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY, or neither",
		);
	}
	if (endpoint && !accessKeyId) {
		throw new Error("Missing env variable S3_ACCESS_KEY_ID");
	}

	s3Client = new S3Client({
		region: region || "auto",
		...(endpoint ? { endpoint, forcePathStyle: true } : {}),
		...(accessKeyId && secretAccessKey
			? { credentials: { accessKeyId, secretAccessKey } }
			: {}),
	});

	return s3Client;
};

/**
 * S3 bucket names are global, so the real name usually differs from the
 * logical one. S3_AVATARS_BUCKET is read at runtime; the NEXT_PUBLIC_ name is
 * fixed at build time and only used as a fallback.
 */
const bucketNameFor = (bucket: keyof typeof config.bucketNames) => {
	const bucketName =
		(bucket === "avatars" && process.env.S3_AVATARS_BUCKET) ||
		config.bucketNames[bucket];
	if (!bucketName) {
		throw new Error("Invalid bucket");
	}
	return bucketName;
};

export const getSignedUploadUrl: GetSignedUploadUrlHandler = async (
	path,
	{ bucket },
) => {
	try {
		// Content-Type is deliberately not signed: callers send image/png or
		// the picked file's type. Reads force a safe type (see getSignedUrl).
		return await getS3SignedUrl(
			getS3Client(),
			new PutObjectCommand({ Bucket: bucketNameFor(bucket), Key: path }),
			{ expiresIn: 60 },
		);
	} catch (e) {
		logger.error(e);

		throw new Error("Could not get signed upload url");
	}
};

export const getSignedUrl: GetSignedUrlHander = async (
	path,
	{ bucket, expiresIn },
) => {
	try {
		// This app's only bucket ("avatars") holds profile pictures. Force
		// image/jpeg + inline on every read, whatever Content-Type the upload
		// sent, so a stored HTML/SVG file can never be served as such (same
		// protection as the Azure provider).
		return await getS3SignedUrl(
			getS3Client(),
			new GetObjectCommand({
				Bucket: bucketNameFor(bucket),
				Key: path,
				ResponseContentType: "image/jpeg",
				ResponseContentDisposition: "inline",
			}),
			{ expiresIn: expiresIn ?? 60 * 60 },
		);
	} catch (e) {
		logger.error(e);
		throw new Error("Could not get signed url");
	}
};
