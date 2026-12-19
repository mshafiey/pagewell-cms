import type { Theme } from "@pagewell/schemas";
import { eq, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { Db } from "../../db/db.js";
import { siteDraft, themes } from "../../db/schema/index.js";

// The live theme, one row. Only Apply writes it, from the site preview's `theme` part.

/** The live theme, or null while the site has none. */
export async function findLiveTheme(db: Db): Promise<Theme | null> {
  const [row] = await db
    .select({ name: themes.name, files: themes.files })
    .from(themes)
    .where(eq(themes.id, "live"));
  return row ?? null;
}

/** The live theme as JSON, for the copy Apply keeps to go back to. */
export const liveThemeJson = sql`(SELECT json_object('name', t.name, 'files', json(t.files)) FROM themes t WHERE t.id = 'live')`;

/** Apply's statements: the preview's theme becomes live, or a removed one goes. */
export const moveTheme = (db: Db, at: string): BatchItem<"sqlite">[] => [
  db
    .insert(themes)
    .select(
      db
        .select({
          id: sql<string>`'live'`.as("id"),
          name: sql<string>`${siteDraft.data}->>'name'`.as("name"),
          files: sql<string>`json(${siteDraft.data}->'files')`.as("files"),
          updatedAt: sql<string>`${at}`.as("updated_at"),
        })
        .from(siteDraft)
        .where(sql`${siteDraft.key} = 'theme' AND ${siteDraft.data} IS NOT NULL`),
    )
    .onConflictDoUpdate({
      target: themes.id,
      set: { name: sql`excluded.name`, files: sql`excluded.files`, updatedAt: sql`excluded.updated_at` },
    }),
  db.delete(themes).where(sql`EXISTS (SELECT 1 FROM site_draft WHERE "key" = 'theme' AND data IS NULL)`),
];
