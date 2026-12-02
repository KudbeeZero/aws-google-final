// Upstash Blob (S3-compatible object storage) client. SERVER-SIDE ONLY.
// UPSTASH_BLOB_TOKEN is a bearer secret for the whole bucket: never import this file from client
// code, never expose the token through a VITE_* variable, and proxy browser uploads through
// Express (signed upload URLs or the SDK's upload handler) instead.
import { Bucket, BlobError, uniquePath } from "@upstash/blob";

export { BlobError, uniquePath };

let cached: Bucket | null | undefined;

/** True when a Blob bucket token is configured (the app must keep working without one). */
export const isBlobConfigured = (): boolean => Boolean(process.env.UPSTASH_BLOB_TOKEN);

/**
 * The shared bucket client, created lazily so a missing token does not crash startup.
 * Returns null when UPSTASH_BLOB_TOKEN is not set.
 */
export const getBucket = (): Bucket | null => {
  if (cached !== undefined) return cached;
  cached = isBlobConfigured() ? Bucket.fromEnv() : null;
  return cached;
};
