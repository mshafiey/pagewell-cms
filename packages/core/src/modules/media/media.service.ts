import { normalizeText } from "@pagewell/i18n";
import {
  type CreateMediaInput,
  MEDIA_MAX_BYTES,
  MEDIA_MAX_PIXELS,
  type Media,
  type MediaListQuery,
  type MediaMimeType,
  type MediaVariantWidth,
  type UpdateMediaInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import { makeCopies } from "./media.copies.js";
import {
  claimVariantWidth,
  deleteMediaRows,
  findMedia,
  insertMedia,
  listMediaRows,
  listPurgeable,
  mediaUsage,
  releaseVariantWidth,
  renameMedia,
  replaceAlt,
  softDeleteMedia,
} from "./media.repo.js";
import { allKeys, httpMetadataFor, mediaKey, sniffMimeType, variantKey } from "./media.rules.js";
import { readPixelSize } from "./media.size.js";
import { stripMetadata } from "./media.strip.js";

export type MediaPage = { items: Media[]; nextCursor: string | null };

/** Deleted media stay in storage this long, so cached live pages and a restore can still use them. */
export const MEDIA_PURGE_AFTER_DAYS = 30;
const PURGE_BATCH = 100;
/** Sizes are added only this soon after the upload; later, a cached file could change under live pages. */
export const VARIANT_WINDOW_MINUTES = 15;

/** Fits a 10 GB free storage plan, with room left for backups. */
export const MEDIA_SITE_QUOTA_BYTES = 8 * 1024 ** 3;
/** Per person (AI clients act as their user) per rolling 24 hours, so one actor cannot fill the site. */
export const MEDIA_DAILY_BYTES_PER_PERSON = 500 * 1024 ** 2;
const DAY_MS = 24 * 60 * 60_000;

const fileError = (message: string) => new AppError("validation", message, { file: [message] });
export const normalizeAlt = (alt: Media["alt"]) =>
  alt.map((a) => ({ ...a, alt: normalizeText(a.alt, a.locale) }));

/** The bytes must fit the type's limit, match the declared size, and really be that type (magic bytes). */
export function checkFile(body: ArrayBuffer, mimeType: MediaMimeType, declaredSize?: number) {
  if (body.byteLength > MEDIA_MAX_BYTES[mimeType]) throw new AppError("payload_too_large", "File too large");
  if (declaredSize !== undefined && body.byteLength !== declaredSize) {
    throw fileError("File size does not match");
  }
  const head = new Uint8Array(body, 0, Math.min(64, body.byteLength));
  if (sniffMimeType(head) !== mimeType) throw fileError("File content does not match its type");
}

/** 413 when `bytes` more would pass the site quota or this person's daily limit. One query. */
export async function checkQuota(deps: Deps, actor: Actor, bytes: number) {
  const since = new Date(Date.parse(deps.clock.now()) - DAY_MS).toISOString();
  const used = await mediaUsage(deps.db, actor.userId, since);
  if (used.total + bytes > MEDIA_SITE_QUOTA_BYTES) {
    throw new AppError("payload_too_large", "Media storage is full. Delete unused files first.");
  }
  if (used.recentByUser + bytes > MEDIA_DAILY_BYTES_PER_PERSON) {
    throw new AppError("payload_too_large", "Daily upload limit reached. Try again tomorrow.");
  }
}

async function audit(
  deps: Deps,
  actor: Actor | null,
  verb: string,
  id?: string,
  meta?: Record<string, unknown>,
) {
  await recordAudit(deps, actor, { action: `media.${verb}`, targetType: "media", targetId: id, meta });
}

/**
 * No `site:changed` here: a new file is not on the site until content uses it.
 * The pixel size saved is the one in the file header when it can be read, else the one sent.
 * Hidden photo data is removed first (ADR 0040), so `size` and the quota count the stored bytes;
 * `contentHash` stays the hash of the sent bytes, so the same file sent again is still found.
 */
export async function uploadMedia(
  deps: Deps,
  actor: Actor,
  input: CreateMediaInput,
  sent: ArrayBuffer,
  contentHash: string | null = null,
): Promise<Media> {
  requirePermission(actor, "media:create");
  await assertMayAddContent(deps);
  checkFile(sent, input.mimeType, input.size);
  const body = stripMetadata(sent, input.mimeType);
  await checkQuota(deps, actor, body.byteLength);
  const id = deps.ids.newId();
  const now = deps.clock.now();
  const real = readPixelSize(body, input.mimeType);
  // The header wins over the size sent, so it must pass the same limit as the schema.
  if (real && Math.max(real.width, real.height) > MEDIA_MAX_PIXELS) {
    throw fileError("Image is too large in pixels");
  }
  const media: Media = {
    id,
    key: mediaKey(id, input.mimeType, now),
    filename: input.filename,
    mimeType: input.mimeType,
    size: body.byteLength,
    width: real?.width ?? input.width ?? null,
    height: real?.height ?? input.height ?? null,
    variants: [],
    alt: normalizeAlt(input.alt),
    uploadedBy: actor.userId,
    createdAt: now,
  };
  await deps.storage.put(media.key, body, httpMetadataFor(media.mimeType, media.filename));
  try {
    await insertMedia(deps.db, media, contentHash);
  } catch (err) {
    await deps.storage.delete([media.key]);
    throw err;
  }
  await audit(deps, actor, "create", id, { mimeType: media.mimeType, size: media.size });
  return makeCopies(deps, media, body);
}

function checkVariantAllowed(deps: Deps, actor: Actor, media: Media, width: MediaVariantWidth) {
  if (media.uploadedBy !== actor.userId) throw new AppError("forbidden", "Only the uploader can add sizes");
  const ageMs = Date.parse(deps.clock.now()) - Date.parse(media.createdAt);
  if (ageMs > VARIANT_WINDOW_MINUTES * 60_000) {
    throw new AppError("conflict", "Sizes can only be added right after the upload");
  }
  if (!media.width || width >= media.width) {
    throw new AppError("validation", "A size must be narrower than the original", {
      width: ["A size must be narrower than the original"],
    });
  }
}

/**
 * A smaller copy made by the browser: only by the uploader, soon after the upload, once per width.
 * Files are cached as immutable, so a stored size never changes (409 on a second try).
 */
export async function addMediaVariant(
  deps: Deps,
  actor: Actor,
  id: string,
  width: MediaVariantWidth,
  body: ArrayBuffer,
): Promise<Media> {
  requirePermission(actor, "media:create");
  const media = await findMedia(deps.db, id);
  if (!media) throw new AppError("not_found", "Media not found");
  checkVariantAllowed(deps, actor, media, width);
  checkFile(body, media.mimeType);
  // Never larger than the original, so usage can count each variant as the original's size.
  if (body.byteLength > media.size) throw fileError("A size must not be larger than the original");
  await checkQuota(deps, actor, media.size);
  if (!(await claimVariantWidth(deps.db, id, width)))
    throw new AppError("conflict", "This size already exists");
  try {
    await deps.storage.put(
      variantKey(media.key, width),
      body,
      httpMetadataFor(media.mimeType, media.filename),
    );
  } catch (err) {
    await releaseVariantWidth(deps.db, id, width);
    throw err;
  }
  await audit(deps, actor, "variant", id, { width });
  return (await findMedia(deps.db, id)) ?? media;
}

export async function listMedia(deps: Deps, actor: Actor, query: MediaListQuery): Promise<MediaPage> {
  requirePermission(actor, "media:read");
  const rows = await listMediaRows(deps.db, query.limit + 1, query.cursor, query.search);
  const items = rows.slice(0, query.limit);
  return { items, nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null };
}

export async function getMedia(deps: Deps, actor: Actor, id: string): Promise<Media> {
  requirePermission(actor, "media:read");
  const media = await findMedia(deps.db, id);
  if (!media) throw new AppError("not_found", "Media not found");
  return media;
}

export async function updateMedia(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdateMediaInput,
): Promise<Media> {
  requirePermission(actor, "media:edit");
  const media = await getMedia(deps, actor, id);
  const next = { ...media, alt: normalizeAlt(input.alt), filename: input.filename ?? media.filename };
  await replaceAlt(deps.db, next);
  if (next.filename !== media.filename) await renameMedia(deps.db, id, next.filename);
  await audit(deps, actor, "update", id);
  await emitSiteChanged(deps, "media", actor);
  return next;
}

/** Soft delete: hidden at once; `purgeDeletedMedia` removes the files later. Never the AI (ADR 0007). */
export async function deleteMedia(deps: Deps, actor: Actor, id: string): Promise<void> {
  requireHumanPermission(actor, "media:delete");
  if (!(await softDeleteMedia(deps.db, id, deps.clock.now()))) {
    throw new AppError("not_found", "Media not found");
  }
  await audit(deps, actor, "delete", id);
  await emitSiteChanged(deps, "media", actor);
}

/** Scheduled job: removes files and rows of media deleted long enough ago. Returns the count. */
export async function purgeDeletedMedia(deps: Deps): Promise<number> {
  const cutoff = new Date(Date.parse(deps.clock.now()) - MEDIA_PURGE_AFTER_DAYS * 86_400_000).toISOString();
  const rows = await listPurgeable(deps.db, cutoff, PURGE_BATCH);
  if (rows.length === 0) return 0;
  await deps.storage.delete(rows.flatMap(allKeys)); // idempotent: a failed row delete is retried next run
  await deleteMediaRows(
    deps.db,
    rows.map((r) => r.id),
  );
  await audit(deps, null, "purge", undefined, { count: rows.length });
  return rows.length;
}
