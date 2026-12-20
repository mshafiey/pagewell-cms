import { MEDIA_EXTENSIONS, type MediaMimeType, type MediaVariantWidth, variantKey } from "@pagewell/schemas";
import type { HttpMetadata } from "../../ports/storage.js";

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));
const startsWith = (bytes: Uint8Array, magic: number[]) => magic.every((b, i) => bytes[i] === b);

/** True when an ISO-BMFF `ftyp` box names AVIF as its major or a compatible brand. */
function isAvif(bytes: Uint8Array): boolean {
  if (bytes.length < 16 || ascii(bytes, 4, 8) !== "ftyp") return false;
  const boxSize = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
  const end = Math.min(boxSize, bytes.length, 64);
  for (let at = 8; at + 4 <= end; at += 4) {
    if (at === 12) continue; // minor version, not a brand
    const brand = ascii(bytes, at, at + 4);
    if (brand === "avif" || brand === "avis") return true;
  }
  return false;
}

/** The real type from the first bytes ("magic bytes"), or null when it is not on the allow-list. */
export function sniffMimeType(bytes: Uint8Array): MediaMimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
  if (ascii(bytes, 0, 5) === "%PDF-") return "application/pdf";
  if (isAvif(bytes)) return "image/avif";
  return null;
}

/** `media/<yyyy>/<mm>/<ulid>.<ext>`. Never the user's file name, so a key cannot carry a path. */
export function mediaKey(id: string, mimeType: MediaMimeType, nowIso: string): string {
  const ext = MEDIA_EXTENSIONS[mimeType][0];
  return `media/${nowIso.slice(0, 4)}/${nowIso.slice(5, 7)}/${id.toLowerCase()}.${ext}`;
}

/** The storage rule lives in `@pagewell/schemas`, so the page renderer builds the same addresses. */
export { variantKey };

/** The original and every variant: what must go when the media is purged. */
export const allKeys = (m: { key: string; variants: MediaVariantWidth[] }) => [
  m.key,
  ...m.variants.map((w) => variantKey(m.key, w)),
];

/**
 * Headers stored with the file, so whoever serves it never needs the database.
 * Keys never change, so caching is forever. PDFs download instead of opening inline on the site's domain.
 */
export function httpMetadataFor(mimeType: MediaMimeType, filename: string): HttpMetadata {
  const http: HttpMetadata = { contentType: mimeType, cacheControl: "public, max-age=31536000, immutable" };
  if (mimeType !== "application/pdf") return http;
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_");
  http.contentDisposition = `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  return http;
}

/**
 * Only keys this module writes: `media/<yyyy>/<mm>/<ulid>[-<width>].<ext>`. Checked on the raw (still
 * encoded) path, so `..`, `%2F` and other prefixes such as `backups/` never match.
 */
const MEDIA_KEY = /^media\/\d{4}\/\d{2}\/[0-9a-z]{26}(-\d{3,4})?\.[a-z0-9]{3,4}$/;

/** The storage key for a request path such as `/media/2026/01/<ulid>.png`, or null when it is not one. */
export function mediaKeyFromPath(rawPath: string): string | null {
  const key = rawPath.slice(1);
  return MEDIA_KEY.test(key) ? key : null;
}

// The weekly backup slots (`backupKey`): the only key core writes outside `media/`.
const BACKUP_KEY = /^backups\/weekly-\d\.json$/;

// Visitor photos of plugin forms (ADR 0051): `plugins/<prefix>/<form>/<entry id>-<n>.<ext>`, never served publicly.
const PLUGIN_PHOTO_KEY =
  /^plugins\/[a-z][a-z0-9_]{0,40}\/[a-z][a-z0-9-]{0,30}\/[0-9a-z]{26}-[1-3]\.(?:jpg|png|webp)$/;

/** True for a key core writes to storage (a media file, a backup slot or a form photo). File stores refuse any other. */
export function isStorageKey(key: string): boolean {
  return MEDIA_KEY.test(key) || BACKUP_KEY.test(key) || PLUGIN_PHOTO_KEY.test(key);
}
