import { inArray } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import type { Db } from "../../db/db.js";
import { media } from "../../db/schema/index.js";
import { AppError, type FieldErrors } from "../../errors.js";

type Ref = { path: string; id: string };

/** Every photo id (`mediaId`, `coverMediaId`) inside a value (block data, a rich text body, an item), with its path. */
export function mediaRefs(value: unknown, path: string, out: Ref[] = []): Ref[] {
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) mediaRefs(item, `${path}.${i}`, out);
  } else if (typeof value === "object" && value !== null) {
    for (const [key, v] of Object.entries(value)) {
      if (/mediaId$/i.test(key) && typeof v === "string") out.push({ path: `${path}.${key}`, id: v });
      else mediaRefs(v, `${path}.${key}`, out);
    }
  }
  return out;
}

// Some hosted SQLite drivers allow 100 bound values per query. More than two queries' worth of new photos
// in one save is refused: the check must never eat the query budget.
const CHUNK = 90;
const MAX_NEW_PHOTOS = 2 * CHUNK;
const MAX_NAMED = 20;

/**
 * The AI may only use photos that are in the library (not deleted). At most two queries; a
 * person's save is not checked (they pick from the library, and an old revision may hold a deleted photo).
 */
export async function assertMediaExist(db: Db, actor: Actor, refs: Ref[]): Promise<void> {
  if (actor.type !== "ai" || refs.length === 0) return;
  const ids = [...new Set(refs.map((r) => r.id))];
  if (ids.length > MAX_NEW_PHOTOS) {
    throw new AppError(
      "validation",
      `Too many new photos in one save (${ids.length}); at most ${MAX_NEW_PHOTOS}`,
    );
  }
  const known = new Set<string>();
  for (let i = 0; i < ids.length; i += CHUNK) {
    const rows = await db
      .select({ id: media.id, deletedAt: media.deletedAt })
      .from(media)
      .where(inArray(media.id, ids.slice(i, i + CHUNK)));
    for (const row of rows) if (!row.deletedAt) known.add(row.id);
  }
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length === 0) return;
  const fields: FieldErrors = {};
  for (const ref of refs.filter((r) => !known.has(r.id)).slice(0, MAX_NAMED)) {
    fields[ref.path] = [`No image with id ${ref.id}`];
  }
  const more = missing.length > MAX_NAMED ? ` and ${missing.length - MAX_NAMED} more` : "";
  throw new AppError(
    "validation",
    `No image with id ${missing.slice(0, MAX_NAMED).join(", ")}${more}`,
    fields,
  );
}

/**
 * Refs of `after` whose photo `before` did not use yet (by id, wherever it sits): an old broken photo never
 * blocks another edit.
 */
export const newRefs = (after: Ref[], before: Ref[]): Ref[] => {
  const old = new Set(before.map((r) => r.id));
  return after.filter((r) => !old.has(r.id));
};

type WithBlocks = { locale: string; blocks: { data: unknown }[] };
type WithBody = { locale: string; body: unknown };

export const pageMediaRefs = (translations: WithBlocks[]): Ref[] =>
  translations.flatMap((t) =>
    t.blocks.flatMap((b, i) => mediaRefs(b.data, `translations.${t.locale}.blocks.${i}.data`)),
  );

export const postMediaRefs = (translations: WithBody[]): Ref[] =>
  translations.flatMap((t) => mediaRefs(t.body, `translations.${t.locale}.body`));
