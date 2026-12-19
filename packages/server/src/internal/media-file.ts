import type { Storage } from "@pagewell/core/ports";
import { mediaKeyFromPath } from "@pagewell/core/public";

// Media keys are never reused (a new version gets a new key), so a file can be kept for a year.
const CACHE = "public, max-age=31536000, immutable";

/**
 * GET or HEAD of a stored media file, or null when the path is not a media key or there is no such
 * file. No database query. The file can never run as a page (`sandbox`, `nosniff`); a PDF downloads.
 */
export async function serveMediaFile(
  storage: Storage,
  rawPath: string,
  method: string,
): Promise<Response | null> {
  const key = mediaKeyFromPath(rawPath);
  if (!key) return null;
  const file = await storage.get(key);
  if (!file) return null;
  const type = file.contentType ?? "application/octet-stream";
  const headers = new Headers({
    "content-type": type,
    "cache-control": CACHE,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "cross-origin-resource-policy": "same-site",
  });
  if (type === "application/pdf") headers.set("content-disposition", "attachment");
  return new Response(method === "HEAD" ? null : file.body, { headers });
}
