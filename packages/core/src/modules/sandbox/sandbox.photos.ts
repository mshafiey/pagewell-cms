import type { Locale, MediaVariantWidth } from "@pagewell/schemas";
import type { mediaTranslations as altTable, media as mediaTable } from "../../db/schema/index.js";
import type { Assets } from "../../ports/assets.js";
import type { HttpMetadata, Storage } from "../../ports/storage.js";
import { allKeys, httpMetadataFor, mediaKey, sniffMimeType } from "../media/media.rules.js";
import type { SamplePhoto } from "./sample.js";

// Sample photos: read from the static files (`Assets`), stored under fresh media keys, with media rows
// (alt text in the site's locales). The sandbox state lists their ids: stop and switch delete only those.

const VARIANTS: MediaVariantWidth[] = [480, 960];
const MIME = "image/webp";

export type PhotoUpload = { key: string; body: ArrayBuffer; http: HttpMetadata };
export type PhotoContext = { locales: readonly Locale[]; newId: () => string; now: string; userId: string };

/**
 * The photos' media rows, the uploads, and `ref → media id` for the blocks, items and covers. A photo
 * whose files the site does not ship is left out (`missing`): its id then names no media, which every
 * page draws like a deleted photo, without a picture (ADR 0066).
 */
export async function samplePhotos(files: Assets, photos: readonly SamplePhoto[], ctx: PhotoContext) {
  const ids = new Map<string, string>();
  const missing = new Set<string>();
  const uploads: PhotoUpload[] = [];
  const media: (typeof mediaTable.$inferInsert)[] = [];
  const mediaTranslations: (typeof altTable.$inferInsert)[] = [];
  for (const p of photos) {
    const id = ctx.newId();
    const key = mediaKey(id, MIME, ctx.now);
    const filename = `${p.file.split("/").pop()}.webp`;
    const http = httpMetadataFor(MIME, filename);
    ids.set(p.ref, id);
    const bodies = await readSizes(files, p.file);
    if (!bodies) {
      missing.add(p.ref);
      continue;
    }
    const keys = allKeys({ key, variants: VARIANTS });
    uploads.push(...bodies.map((body, i) => ({ key: keys[i] as string, body, http })));
    media.push({
      id,
      key,
      filename,
      mimeType: MIME,
      size: bodies[0]?.byteLength ?? 0,
      width: p.width,
      height: p.height,
      variants: VARIANTS,
      variantBytes: bodies.slice(1).reduce((sum, body) => sum + body.byteLength, 0),
      uploadedBy: ctx.userId,
      createdAt: ctx.now,
    });
    mediaTranslations.push(...ctx.locales.map((locale) => ({ mediaId: id, locale, alt: p.alt[locale] })));
  }
  return { ids, missing, uploads, rows: { media, mediaTranslations } };
}

export type PhotoRows = Awaited<ReturnType<typeof samplePhotos>>["rows"];

/**
 * The original, then its smaller copies; null when the site does not ship them all. A file that is not
 * WebP counts as missing: some hosts answer with a page.
 */
async function readSizes(files: Assets, file: string): Promise<ArrayBuffer[] | null> {
  const bodies: ArrayBuffer[] = [];
  for (const size of ["", ...VARIANTS.map((w) => `-${w}`)]) {
    const body = await files.read(`samples/${file}${size}.webp`);
    if (!body || sniffMimeType(new Uint8Array(body).subarray(0, 16)) !== MIME) return null;
    bodies.push(body);
  }
  return bodies;
}

/** One file at a time: some hosts allow only a few open connections per request. */
export async function putPhotos(storage: Storage, uploads: readonly PhotoUpload[]) {
  for (const u of uploads) await storage.put(u.key, u.body, u.http);
}
