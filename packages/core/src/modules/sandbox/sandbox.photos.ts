import type { Locale, MediaVariantWidth } from "@pagewell/schemas";
import type { mediaTranslations as altTable, media as mediaTable } from "../../db/schema/index.js";
import type { Assets } from "../../ports/assets.js";
import type { HttpMetadata, Storage } from "../../ports/storage.js";
import { httpMetadataFor, mediaKey, sniffMimeType, variantKey } from "../media/media.rules.js";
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
    const found = await readSizes(files, p.file);
    if (!found) {
      missing.add(p.ref);
      continue;
    }
    uploads.push({ key, body: found.original, http });
    for (const { width, body } of found.copies) uploads.push({ key: variantKey(key, width), body, http });
    media.push({
      id,
      key,
      filename,
      mimeType: MIME,
      size: found.original.byteLength,
      width: p.width,
      height: p.height,
      variants: VARIANTS,
      uploadedBy: ctx.userId,
      createdAt: ctx.now,
    });
    mediaTranslations.push(...ctx.locales.map((locale) => ({ mediaId: id, locale, alt: p.alt[locale] })));
  }
  return { ids, missing, uploads, rows: { media, mediaTranslations } };
}

export type PhotoRows = Awaited<ReturnType<typeof samplePhotos>>["rows"];

/** The original and its smaller copies, or null when the site does not ship all of them. */
async function readSizes(files: Assets, file: string) {
  const original = await readWebp(files, `${file}.webp`);
  if (!original) return null;
  const copies: { width: MediaVariantWidth; body: ArrayBuffer }[] = [];
  for (const width of VARIANTS) {
    const body = await readWebp(files, `${file}-${width}.webp`);
    if (!body) return null;
    copies.push({ width, body });
  }
  return { original, copies };
}

/** A shipped file, or null when there is none or it is something else (some hosts answer with a page). */
async function readWebp(files: Assets, file: string): Promise<ArrayBuffer | null> {
  const body = await files.read(`samples/${file}`);
  if (!body) return null;
  return sniffMimeType(new Uint8Array(body, 0, Math.min(16, body.byteLength))) === MIME ? body : null;
}

/** One file at a time: some hosts allow only a few open connections per request. */
export async function putPhotos(storage: Storage, uploads: readonly PhotoUpload[]) {
  for (const u of uploads) await storage.put(u.key, u.body, u.http);
}
