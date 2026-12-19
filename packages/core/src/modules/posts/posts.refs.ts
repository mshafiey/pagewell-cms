import { eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { categories, media, tags } from "../../db/schema/index.js";

type Refs = { categoryId: string | null; tagIds: string[]; coverMediaId: string | null };

/**
 * Which reference of a post does not exist, as `{ field: [message] }`. Runs only after a FOREIGN KEY error,
 * so a normal save costs no extra query. Ids are ours (ULIDs, checked by the schema), safe to name.
 */
export async function missingRefs(db: Db, refs: Refs): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  if (refs.categoryId) {
    const found = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.id, refs.categoryId));
    if (!found.length) out.categoryId = [`No category with id ${refs.categoryId}`];
  }
  if (refs.tagIds.length) {
    const found = await db.select({ id: tags.id }).from(tags).where(inArray(tags.id, refs.tagIds));
    const known = new Set(found.map((r) => r.id));
    const missing = refs.tagIds.filter((id) => !known.has(id));
    if (missing.length) out.tagIds = [`No tag with id ${missing.join(", ")}`];
  }
  if (refs.coverMediaId) {
    const found = await db.select({ id: media.id }).from(media).where(eq(media.id, refs.coverMediaId));
    if (!found.length) out.coverMediaId = [`No image with id ${refs.coverMediaId}`];
  }
  return out;
}
