import { sql } from "drizzle-orm";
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
