import type { List } from "@pagewell/schemas";
import { and, eq, isNull, like, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { batchGuardWith, type Db, runGuarded } from "../../db/db.js";
import {
  lists,
  menus,
  pages,
  pageTranslations,
  previewLinks,
  siteApplied,
  siteAppliedParts,
  siteDraft,
  siteDraftSteps,
} from "../../db/schema/index.js";
import { type AuditRow, insertAuditRow } from "../audit/audit.repo.js";
import { siteVersionBump } from "../live/site-version.js";
import { noteNewRows, reindexPagesStatement, searchRowsOfDraft } from "../search/search.repo.js";
import { upsertSettingsStatement } from "../settings/settings.repo.js";
import { isNewestStep, isPartKey, liveAtOf } from "./draft.repo.js";
import { liveThemeJson, moveTheme } from "./theme.repo.js";

// Apply moves the changed parts to the live tables inside the database, in one batch (ADR 0021): the server
// never reads the pages and menus.

/** Versions kept for "go back". */
const APPLIED_MAX = 5;

const isPage = like(siteDraft.key, "page:%");
const isMenu = like(siteDraft.key, "menu:%");
const isList = like(siteDraft.key, "list:%");
const exists = sql`${siteDraft.data} IS NOT NULL`;
/** The id in `page:<id>` and `list:<id>`. */
const partId = sql<string>`substr(${siteDraft.key}, 6)`;
const pageIds = (db: Db, where = isPage) => db.select({ id: partId }).from(siteDraft).where(where);
const field = (name: string) => sql`${siteDraft.data}->>${sql.raw(`'$.${name}'`)}`;

/**
 * The live value of a page or menu as the preview stores it; null when it is not live. `json_patch` leaves out
 * the fields that are null in its second part: the page schema wants an empty SEO text to be missing.
 */
const livePage = sql`(SELECT json_object('translations', json_group_array(json_patch(
    json_object('blocks', json(t.blocks)), json_object('locale', t.locale, 'title', t.title, 'slug', t.slug,
    'seoTitle', t.seo_title, 'seoDescription', t.seo_description))))
  FROM page_translations t JOIN pages p ON p.id = t.page_id
  WHERE p.id = ${partId} AND p.status = 'published' AND p.trashed_at IS NULL HAVING count(*) > 0)`;
const liveMenu = sql`(SELECT json_object('id', m.id, 'key', m."key", 'locale', m.locale, 'items', json(m.items))
  FROM menus m WHERE 'menu:' || m."key" || ':' || m.locale = ${siteDraft.key})`;
const liveList = sql`(SELECT l.data FROM lists l WHERE l.id = ${partId})`;
const liveSearch = sql`(SELECT json_group_array(json_object('locale', s.locale, 'title', s.title, 'body', s.body))
  FROM search_rows r CROSS JOIN search_index s ON s.rowid = r.id WHERE r.entity_type = 'page' AND r.entity_id = ${partId})`;

/** The small parts, written by the server: `live` = their values before this Apply, by key. */
export type ApplyInput = {
  id: string;
  step: string;
  by: string;
  at: string;
  live: Record<string, unknown>;
  settings: [string, unknown][];
  audit: AuditRow;
};

function keepLive(db: Db, { id, by, at, live }: ApplyInput): BatchItem<"sqlite">[] {
  const small = sql`(SELECT j.value FROM json_each(${JSON.stringify(live)}) j WHERE j."key" = ${siteDraft.key})`;
  return [
    db.insert(siteApplied).values({ id, createdBy: by, createdAt: at }),
    db.insert(siteAppliedParts).select(
      db
        .select({
          appliedId: sql<string>`${id}`.as("applied_id"),
          key: siteDraft.key,
          data: sql<string | null>`CASE WHEN ${isPage} THEN ${livePage} WHEN ${isMenu} THEN ${liveMenu}
            WHEN ${isList} THEN ${liveList} WHEN ${siteDraft.key} = 'theme' THEN ${liveThemeJson} ELSE ${small} END`.as(
            "data",
          ),
          search: sql<string | null>`CASE WHEN ${isPage} THEN ${liveSearch} END`.as("search"),
        })
        .from(siteDraft),
    ),
    db
      .delete(siteApplied)
      .where(
        sql`${siteApplied.seq} NOT IN (SELECT seq FROM site_applied ORDER BY seq DESC LIMIT ${APPLIED_MAX})`,
      ),
  ];
}

function movePages(db: Db, { by, at }: ApplyInput): BatchItem<"sqlite">[] {
  const text = (name: string) => sql<string>`t.value->>${sql.raw(`'${name}'`)}`;
  return [
    db
      .insert(pages)
      .select(
        db
          .select({
            id: partId.as("id"),
            status: sql<"published">`'published'`.as("status"),
            authorId: sql<string>`${by}`.as("author_id"),
            publishAt: sql<string | null>`NULL`.as("publish_at"),
            publishedAt: sql<string>`${at}`.as("published_at"),
            createdAt: sql<string>`${at}`.as("created_at"),
            updatedAt: sql<string>`${at}`.as("updated_at"),
            trashedAt: sql<string | null>`NULL`.as("trashed_at"),
            reviewNote: sql<null>`NULL`.as("review_note"),
            isHome: sql<boolean>`0`.as("is_home"),
          })
          .from(siteDraft)
          .where(and(isPage, exists)),
      )
      .onConflictDoUpdate({
        target: pages.id,
        set: {
          status: "published",
          publishAt: null,
          publishedAt: sql`coalesce(${pages.publishedAt}, excluded.published_at)`,
          updatedAt: sql`excluded.updated_at`,
          trashedAt: null,
        },
      }),
    // Every page the apply makes live or trashes is no draft any more: its guest links end for good.
    db
      .delete(previewLinks)
      .where(and(eq(previewLinks.kind, "page"), sql`${previewLinks.targetId} IN ${pageIds(db)}`)),
    // A removed page goes to the trash with its content, so it can be found there too.
    db
      .update(pages)
      .set({ status: "draft", trashedAt: at, updatedAt: at })
      .where(sql`${pages.id} IN ${pageIds(db, and(isPage, isNull(siteDraft.data)))}`),
    // All old addresses first: two pages may swap theirs.
    db.delete(pageTranslations).where(sql`${pageTranslations.pageId} IN ${pageIds(db, and(isPage, exists))}`),
    db.insert(pageTranslations).select(
      db
        .select({
          pageId: partId.as("page_id"),
          locale: text("locale").as("locale"),
          title: text("title").as("title"),
          slug: text("slug").as("slug"),
          blocks: sql<never[]>`t.value->'blocks'`.as("blocks"),
          seoTitle: text("seoTitle").as("seo_title"),
          seoDescription: text("seoDescription").as("seo_description"),
        })
        .from(siteDraft)
        .innerJoin(sql`json_each(${siteDraft.data}, '$.translations') t`, sql`true`)
        .where(and(isPage, exists)),
    ),
    ...searchRowsOfDraft(db, pageIds(db)),
  ];
}

const moveMenus = (db: Db, { at }: ApplyInput): BatchItem<"sqlite">[] => [
  db
    .insert(menus)
    .select(
      db
        .select({
          id: sql<string>`${field("id")}`.as("id"),
          key: sql<string>`${field("key")}`.as("key"),
          locale: sql<string>`${field("locale")}`.as("locale"),
          items: sql<never[]>`${siteDraft.data}->'$.items'`.as("items"),
          updatedAt: sql<string>`${at}`.as("updated_at"),
        })
        .from(siteDraft)
        .where(and(isMenu, exists)),
    )
    .onConflictDoUpdate({
      target: [menus.key, menus.locale],
      set: { items: sql`excluded.items`, updatedAt: sql`excluded.updated_at` },
    }),
  db
    .delete(menus)
    .where(
      sql`'menu:' || ${menus.key} || ':' || ${menus.locale} IN (SELECT "key" FROM site_draft WHERE data IS NULL)`,
    ),
];

const moveLists = (db: Db, { at }: ApplyInput): BatchItem<"sqlite">[] => [
  db
    .insert(lists)
    .select(
      db
        .select({
          id: partId.as("id"),
          data: sql<List>`${siteDraft.data}`.as("data"),
          updatedAt: sql<string>`${at}`.as("updated_at"),
        })
        .from(siteDraft)
        .where(and(isList, exists)),
    )
    .onConflictDoUpdate({
      target: lists.id,
      set: { data: sql`excluded.data`, updatedAt: sql`excluded.updated_at` },
    }),
  db.delete(lists).where(sql`'list:' || ${lists.id} IN (SELECT "key" FROM site_draft WHERE data IS NULL)`),
];

/**
 * True while the person saw the newest step, no live part changed meanwhile, no removed page is the front page
 * and no post took an address. Checked inside the transaction.
 */
const readyToApply = (step: string) => sql`${isNewestStep(step)}
  AND NOT EXISTS (SELECT 1 FROM site_draft d WHERE ${isPartKey(sql`d."key"`)}
    AND d.live_at <> ${liveAtOf(sql`d."key"`)})
  AND NOT EXISTS (SELECT 1 FROM site_draft d JOIN pages p ON d."key" = 'page:' || p.id
    WHERE d.data IS NULL AND p.is_home = 1)
  AND NOT EXISTS (SELECT 1 FROM site_draft d, json_each(d.data, '$.translations') t
    JOIN post_translations pt ON pt.slug = t.value->>'slug' AND pt.locale = t.value->>'locale'
    WHERE d."key" LIKE 'page:%')`;

/** All or nothing. False = the preview or the live site is no longer as the person saw it. */
export function applyDraft(
  db: Db,
  input: ApplyInput,
  has: { pages: boolean; menus: boolean; lists: boolean; theme: boolean },
) {
  return runGuarded(db, [
    batchGuardWith(db, readyToApply(input.step)),
    // Before `keepLive`: it reads the live search rows of the pages through the notes.
    ...(has.pages ? [noteNewRows(db)] : []),
    ...keepLive(db, input),
    ...(has.pages ? movePages(db, input) : []),
    ...(has.menus ? moveMenus(db, input) : []),
    ...(has.lists ? moveLists(db, input) : []),
    ...(has.theme ? moveTheme(db, input.at) : []),
    ...(input.settings.length > 0 ? [upsertSettingsStatement(db, input.settings, input.at, input.by)] : []),
    ...(has.pages || has.lists ? [reindexPagesStatement(db)] : []),
    siteVersionBump(db, input.at),
    db.delete(siteDraftSteps),
    db.delete(siteDraft),
    insertAuditRow(db, input.audit),
  ]);
}
