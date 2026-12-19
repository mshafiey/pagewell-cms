import { type SQL, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";

export type PageHeadRow = { id: string; locale: string; title: string; slug: string; isHome: number };

/**
 * The name and address of every page as the site preview shows it, one row per language: the live pages, and the
 * changed and new ones of the preview on top. A page the preview removes keeps its live words.
 */
export const listPageHeads = (db: Db) =>
  db.all<PageHeadRow>(sql`
    SELECT p.id, t.locale, t.title, t.slug, p.is_home AS isHome FROM pages p JOIN page_translations t ON t.page_id = p.id
      WHERE p.status = 'published' AND p.trashed_at IS NULL
        AND 'page:' || p.id NOT IN (SELECT "key" FROM site_draft WHERE data IS NOT NULL)
    UNION ALL
    SELECT substr(d."key", 6), t.value->>'locale', t.value->>'title', t.value->>'slug',
        EXISTS (SELECT 1 FROM pages p WHERE p.id = substr(d."key", 6) AND p.is_home = 1)
      FROM site_draft d, json_each(d.data, '$.translations') t WHERE d."key" LIKE 'page:%'
    ORDER BY 1, 2`);

/**
 * The titles and addresses, in every language, of every page a template must not add again: live or
 * not (not in the trash), and the pages of the site preview.
 */
export const listPageNames = (db: Db) =>
  db.all<{ title: string; slug: string }>(sql`
    SELECT t.title, t.slug FROM pages p JOIN page_translations t ON t.page_id = p.id
      WHERE p.trashed_at IS NULL
    UNION
    SELECT t.value->>'title', t.value->>'slug' FROM site_draft d, json_each(d.data, '$.translations') t
      WHERE d."key" LIKE 'page:%'`);

/**
 * The name of a page (its titles) or list in each language, as a JSON array of `{ locale, name }`, for
 * "What changed". A removed part has no data in the preview, so it keeps its live name.
 */
export const partNamesOf = (key: SQL, data: SQL) => sql<string | null>`CASE
  WHEN ${key} LIKE 'page:%' AND ${data} IS NOT NULL THEN (SELECT json_group_array(json_object('locale',
    t.value->>'locale', 'name', t.value->>'title')) FROM json_each(${data}, '$.translations') t)
  WHEN ${key} LIKE 'page:%' THEN (SELECT json_group_array(json_object('locale', pt.locale, 'name', pt.title))
    FROM page_translations pt WHERE pt.page_id = substr(${key}, 6))
  WHEN ${key} LIKE 'list:%' THEN (SELECT json_group_array(json_object('locale', t.value->>'locale', 'name',
    t.value->>'name')) FROM json_each(coalesce(${data}, (SELECT l.data FROM lists l WHERE l.id = substr(${key}, 6))),
    '$.texts') t) END`;
