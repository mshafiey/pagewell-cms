import type { Locale, MediaVariantWidth } from "@pagewell/schemas";
import type { mediaTranslations as altTable, media as mediaTable } from "../../db/schema/index.js";
import { AppError } from "../../errors.js";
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

/** The photos' media rows, the uploads, and `ref → media id` for the blocks and covers. */
export async function samplePhotos(files: Assets, photos: readonly SamplePhoto[], ctx: PhotoContext) {
  const ids = new Map<string, string>();
  const uploads: PhotoUpload[] = [];
  const media: (typeof mediaTable.$inferInsert)[] = [];
  const mediaTranslations: (typeof altTable.$inferInsert)[] = [];
  for (const p of photos) {
    const id = ctx.newId();
    const key = mediaKey(id, MIME, ctx.now);
    const filename = `${p.file.split("/").pop()}.webp`;
    const http = httpMetadataFor(MIME, filename);
    const original = await read(files, `${p.file}.webp`);
    uploads.push({ key, body: original, http });
    for (const w of VARIANTS) {
      uploads.push({ key: variantKey(key, w), body: await read(files, `${p.file}-${w}.webp`), http });
    }
    ids.set(p.ref, id);
    media.push({
      id,
      key,
      filename,
      mimeType: MIME,
      size: original.byteLength,
      width: p.width,
      height: p.height,
      variants: VARIANTS,
      uploadedBy: ctx.userId,
      createdAt: ctx.now,
    });
    mediaTranslations.push(...ctx.locales.map((locale) => ({ mediaId: id, locale, alt: p.alt[locale] })));
  }
  return { ids, uploads, rows: { media, mediaTranslations } };
}

export type PhotoRows = Awaited<ReturnType<typeof samplePhotos>>["rows"];

/**
 * A shipped file. A missing or wrong one means the site runs without its asset files: say so plainly,
 * so the owner can set up without the sample site.
 */
async function read(files: Assets, file: string): Promise<ArrayBuffer> {
  const body = await files.read(`samples/${file}`);
  const head = body && new Uint8Array(body, 0, Math.min(16, body.byteLength));
  if (!body || !head || sniffMimeType(head) !== MIME) {
    throw new AppError(
      "conflict",
      `Sample photo missing: ${file}. This site has no sample photos installed; set it up without the sample site.`,
    );
  }
  return body;
}

/** One file at a time: some hosts allow only a few open connections per request. */
export async function putPhotos(storage: Storage, uploads: readonly PhotoUpload[]) {
  for (const u of uploads) await storage.put(u.key, u.body, u.http);
}
