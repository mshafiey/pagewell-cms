import { CreateMediaInputSchema, MEDIA_MAX_BYTES, type Media, type MediaMimeType } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { uploadMedia } from "./media.service.js";
import { readPixelSize } from "./media.size.js";
import { isWholeFile } from "./media.whole.js";

// A photo from an https address the owner gives their AI. The server fetches it once: https only, no
// address of a machine (localhost, IP numbers), at most 3 redirects, 10 seconds, the photo size cap, images only.
// A named host can still resolve to a private address: an adapter whose host can reach a private network
// must refuse those connections in its outgoing fetch.

const TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 3;
/** The photo types the AI may bring in, by their content type (never a PDF). */
export const PHOTO_TYPES: Partial<Record<string, { mime: MediaMimeType; ext: string }>> = {
  "image/jpeg": { mime: "image/jpeg", ext: "jpg" },
  "image/png": { mime: "image/png", ext: "png" },
  "image/webp": { mime: "image/webp", ext: "webp" },
  "image/avif": { mime: "image/avif", ext: "avif" },
};
const BAD_ADDRESS =
  "Give a full https address of a photo on the internet, like https://example.com/photo.jpg";
const NOT_PHOTO = "That address is not a JPEG, PNG, WebP or AVIF photo.";
const TOO_BIG = "The photo at that address is too big.";
const NO_ANSWER =
  "The photo could not be fetched from that address. Ask the owner for the file or an upload link.";

/** An https address of a named host on the default port; never a bare IP number or a local name. */
export function safePhotoUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // A trailing dot ("localhost.") names the same host.
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const ipLike = /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");
  const local =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".");
  if (url.protocol !== "https:" || url.port || url.username || url.password || ipLike || local) return null;
  return url;
}

async function fetchFollowing(url: URL, signal: AbortSignal): Promise<Response> {
  let at = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await fetch(at, { redirect: "manual", signal, headers: { accept: "image/*" } });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) return res;
    const safe = safePhotoUrl(new URL(next, at).toString());
    if (!safe) throw new AppError("validation", BAD_ADDRESS);
    at = safe;
  }
  throw new AppError("validation", NO_ANSWER);
}

/** The body, read up to `max` bytes; more is refused before it is all read. */
async function readCapped(res: Response, max: number): Promise<ArrayBuffer> {
  const reader = res.body?.getReader();
  if (!reader) return new ArrayBuffer(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new AppError("payload_too_large", TOO_BIG);
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out.buffer;
}

/** The create input of a photo that came whole, with its size read from the file. */
export function photoInput(bytes: ArrayBuffer, mimeType: MediaMimeType, ext: string) {
  const size = bytes.byteLength ? readPixelSize(bytes, mimeType) : null;
  if (!size || !isWholeFile(bytes, mimeType)) throw new AppError("validation", NOT_PHOTO);
  return CreateMediaInputSchema.parse({
    filename: `photo.${ext}`,
    mimeType,
    size: bytes.byteLength,
    ...size,
  });
}

/** The photo at `raw` becomes a photo of the library, uploaded by this actor and checked like any other. */
export async function uploadMediaFromUrl(deps: Deps, actor: Actor, raw: string): Promise<Media> {
  requirePermission(actor, "media:create");
  const url = safePhotoUrl(raw);
  if (!url) throw new AppError("validation", BAD_ADDRESS);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const res = await fetchFollowing(url, signal).catch((err: unknown) => {
    throw err instanceof AppError ? err : new AppError("validation", NO_ANSWER);
  });
  if (!res.ok) throw new AppError("validation", NO_ANSWER);
  const type = PHOTO_TYPES[(res.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? ""];
  if (!type) throw new AppError("validation", NOT_PHOTO);
  const max = MEDIA_MAX_BYTES[type.mime];
  if (Number(res.headers.get("content-length") ?? 0) > max) throw new AppError("payload_too_large", TOO_BIG);
  const bytes = await readCapped(res, max);
  return uploadMedia(deps, actor, photoInput(bytes, type.mime, type.ext), bytes);
}
