import { MEDIA_EXTENSIONS, type MediaMimeType } from "@pagewell/schemas";
import { AppError } from "../errors.js";
import { sniffMimeType } from "../modules/media/media.rules.js";
import { stripMetadataStrict } from "../modules/media/media.strip.js";
import type { Storage, StoredObject } from "../ports/storage.js";
import { type Collector, fail, pluginPrefix } from "./context.js";
import type { PluginFormPhotos, PluginPublicForm } from "./contract.js";

// Visitor photos with a plugin form entry (ADR 0051). Checked by their bytes, stripped of hidden data
// and kept under `plugins/<prefix>/<form>/`, apart from the media library: never public, and removed
// with their entry. Only people with the form's photo permission see them, through the admin.

/** Most photos one entry may have. */
export const FORM_PHOTOS_MAX = 3;
/** Largest photo a form may accept. */
export const FORM_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const DEFAULT_PHOTO_BYTES = 2 * 1024 * 1024;
const MIN_PHOTO_BYTES = 64 * 1024;
/** Photos only: no PDF or AVIF from strangers (AVIF keeps its hidden data, ADR 0051). */
const PHOTO_TYPES = new Set<MediaMimeType>(["image/jpeg", "image/png", "image/webp"]);
/** `<entry id>-<n>.<ext>`: what a form's row keeps and the admin asks for. */
const PHOTO_NAME = /^[0-9a-z]{26}-[1-3]\.(?:jpg|png|webp)$/;

/** The checked photo settings of a form, with the bytes one entry may add. */
export type FormPhotos = { max: number; maxBytes: number; permission: string };

/** True when the plugin's migrations name `photos TEXT` (a missing column would fail every entry). */
const hasPhotosColumn = (migrations: readonly { sql: string }[]) =>
  migrations.some((m) => /\bphotos\s+TEXT\b/i.test(m.sql));

/** At start: 1 to 3 photos, a size in bounds, a known permission and a `photos TEXT` column. */
export function checkFormPhotos<I>(c: Collector, form: PluginPublicForm<I>): FormPhotos | undefined {
  const def: PluginFormPhotos | undefined = form.photos;
  if (!def) return undefined;
  const { id } = c.plugin;
  const maxBytes = def.maxBytes ?? DEFAULT_PHOTO_BYTES;
  if (!Number.isInteger(def.max) || def.max < 1 || def.max > FORM_PHOTOS_MAX)
    fail(id, `form ${form.name}: photos.max must be 1 to ${FORM_PHOTOS_MAX}`);
  if (!Number.isInteger(maxBytes) || maxBytes < MIN_PHOTO_BYTES || maxBytes > FORM_PHOTO_MAX_BYTES)
    fail(id, `form ${form.name}: photos.maxBytes must be ${MIN_PHOTO_BYTES} to ${FORM_PHOTO_MAX_BYTES}`);
  c.known(def.permission);
  if (!hasPhotosColumn(c.plugin.migrations))
    fail(id, `form ${form.name}: the table needs a photos TEXT column`);
  return { max: def.max, maxBytes, permission: def.permission };
}

/** A photo that passed: its bytes without hidden data and its type. */
export type CheckedPhoto = { bytes: ArrayBuffer; type: MediaMimeType };

const photoError = (message: string) => new AppError("validation", "Invalid input", { photos: [message] });

/** The visitor's files as photos, or a validation error: too many, too large, empty or not a photo. */
export function checkPhotos(files: readonly ArrayBuffer[], photos: FormPhotos | undefined): CheckedPhoto[] {
  if (files.length === 0) return [];
  if (!photos) throw photoError("This form takes no photos");
  if (files.length > photos.max) throw photoError(`At most ${photos.max} photos`);
  return files.map((file) => {
    if (file.byteLength === 0 || file.byteLength > photos.maxBytes)
      throw photoError("A photo is empty or too large");
    const type = sniffMimeType(new Uint8Array(file, 0, Math.min(file.byteLength, 64)));
    if (!type || !PHOTO_TYPES.has(type)) throw photoError("Photos must be JPEG, PNG or WebP");
    const bytes = stripMetadataStrict(file, type); // fails closed: an odd file could keep its GPS
    if (!bytes) throw photoError("A photo could not be read");
    return { bytes, type };
  });
}

/** Where a form's photos live: `plugins/<prefix>/<form>/`, apart from `media/`, so a media purge never meets them. */
export const photoFolder = (pluginId: string, form: string) => `plugins/${pluginPrefix(pluginId)}/${form}/`;

/** Stores an entry's photos; returns their names. Not public: no long cache, never inline elsewhere. */
export async function storePhotos(
  storage: Storage,
  folder: string,
  entryId: string,
  photos: readonly CheckedPhoto[],
): Promise<string[]> {
  const names = photos.map((p, i) => `${entryId.toLowerCase()}-${i + 1}.${MEDIA_EXTENSIONS[p.type][0]}`);
  const put = (p: CheckedPhoto, i: number) =>
    storage.put(`${folder}${names[i] ?? ""}`, p.bytes, {
      contentType: p.type,
      cacheControl: "private, no-store",
    });
  // Every write settles before any cleanup, so a slow write cannot land after its delete.
  const done = await Promise.allSettled(photos.map(put));
  const failed = done.find((d) => d.status === "rejected");
  if (failed) {
    await deletePhotos(storage, folder, names); // none left behind when one write fails
    throw failed.reason;
  }
  return names;
}

/** Removes photos by name (a purge, or an entry whose row could not be written). */
export async function deletePhotos(storage: Storage, folder: string, names: readonly string[]) {
  const keys = names.filter((n) => PHOTO_NAME.test(n)).map((n) => `${folder}${n}`);
  if (keys.length > 0) await storage.delete(keys);
}

/** One photo for the admin, by a name the row could hold; anything else is null (a 404). */
export async function readPhoto(
  storage: Storage,
  folder: string,
  name: string,
): Promise<StoredObject | null> {
  return PHOTO_NAME.test(name) ? storage.get(`${folder}${name}`) : null;
}

/** The names a row keeps (`photos` column, JSON); a broken value is no photos. */
export function photoNames(value: unknown): string[] {
  if (typeof value !== "string" || value === "") return [];
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list)
      ? list.filter((n): n is string => typeof n === "string" && PHOTO_NAME.test(n))
      : [];
  } catch {
    return [];
  }
}
