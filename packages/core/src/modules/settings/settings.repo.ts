import { eq, not, type SQL, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { settings } from "../../db/schema/index.js";

/** Every stored top-level key with its value and the time it last changed. One query. */
export async function loadSettingRows(db: Db) {
  return db
    .select({ key: settings.key, value: settings.value, updatedAt: settings.updatedAt })
    .from(settings);
}

/** A change of several keys as one statement: all or nothing, and it can join a batch. Needs one entry. */
export const upsertSettingsStatement = (db: Db, entries: [string, unknown][], at: string, by: string) =>
  db
    .insert(settings)
    .values(entries.map(([key, value]) => ({ key, value, updatedAt: at, updatedBy: by })))
    .onConflictDoUpdate({
      target: settings.key,
      set: {
        value: sql`excluded.value`,
        updatedAt: sql`excluded.updated_at`,
        updatedBy: sql`excluded.updated_by`,
      },
    });

/** Never the newest row, so the settings version (a cache key) does not change with a job. */
const JOB_AT = "1970-01-01T00:00:00.000Z";

/** One stored value without the rest of the settings, or null. Also how far a job is (its own key). */
export async function readSettingValue<T>(db: Db, key: string): Promise<T | null> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, key));
  return (row?.value as T | undefined) ?? null;
}

/** Batch statement: remember how far a job is, under its own key. */
export const jobStateStatement = (db: Db, key: string, value: object, { unless }: { unless?: SQL } = {}) =>
  db
    .insert(settings)
    .values({ key, value, updatedAt: JOB_AT, updatedBy: null })
    .onConflictDoUpdate({ target: settings.key, set: { value }, ...(unless && { setWhere: not(unless) }) });
