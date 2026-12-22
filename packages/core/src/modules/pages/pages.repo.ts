import type { ContentStatus, Page, PageListQuery, PostCounts, ReviewNote } from "@pagewell/schemas";
import {
  and,
  desc,
  eq,
  exists,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { type Db, guardedUpdatedAt, runBatch, runGuarded } from "../../db/db.js";
import { pages, pageTranslations } from "../../db/schema/index.js";
import { aiTouched, countEntries } from "../entry-queries.js";
import { mainFirst, mainLocale } from "../main-first.js";
import { deleteLinksOf } from "../preview-links/preview-links.repo.js";

type TranslationRow = typeof pageTranslations.$inferSelect & { main: string | null };

function toTranslation({ pageId: _pageId, main: _main, ...t }: TranslationRow) {
  return { ...t, seoTitle: t.seoTitle ?? undefined, seoDescription: t.seoDescription ?? undefined };
}

/** Pages with translations: 2 queries for any number of ids. Order follows `ids`. */
export async function loadPages(db: Db, ids: string[]): Promise<Page[]> {
  if (ids.length === 0) return [];
  const [rows, trs] = await Promise.all([
    db.select().from(pages).where(inArray(pages.id, ids)),
    db
      .select({ ...getTableColumns(pageTranslations), main: mainLocale })
      .from(pageTranslations)
      .where(inArray(pageTranslations.pageId, ids)),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const own = trs.filter((t) => t.pageId === id);
    const translations = mainFirst(own.map(toTranslation), own[0]?.main) as Page["translations"];
    return [{ ...row, translations }];
  });
}

export async function findPage(db: Db, id: string): Promise<Page | undefined> {
  return (await loadPages(db, [id]))[0];
}

// `!` is the LIKE escape character (declared with ESCAPE below): SQLite has no default one.
const escapeLike = (s: string) => s.replace(/[!%_]/g, (c) => `!${c}`);

/** Newest update first. Cursor `<updatedAt>|<id>`. Returns up to `limit` rows (one query). */
export async function listPageIds(db: Db, query: PageListQuery, q: string | undefined, limit: number) {
  const [cursorAt, cursorId] = query.cursor?.split("|") ?? [];
  const translation = (extra: SQL | undefined) =>
    db
      .select({ one: pageTranslations.pageId })
      .from(pageTranslations)
      .where(and(eq(pageTranslations.pageId, pages.id), extra));
  const where = and(
    query.trashed === "true" ? isNotNull(pages.trashedAt) : isNull(pages.trashedAt),
    query.status ? eq(pages.status, query.status) : undefined,
    query.locale ? exists(translation(eq(pageTranslations.locale, query.locale))) : undefined,
    query.ai === "true" ? aiTouched(db, pages, "page") : undefined,
    q
      ? exists(translation(sql`${pageTranslations.title} LIKE ${`%${escapeLike(q)}%`} ESCAPE '!'`))
      : undefined,
    cursorAt && cursorId
      ? or(lt(pages.updatedAt, cursorAt), and(eq(pages.updatedAt, cursorAt), lt(pages.id, cursorId)))
      : undefined,
  );
  return db
    .select({ id: pages.id, updatedAt: pages.updatedAt })
    .from(pages)
    .where(where)
    .orderBy(desc(pages.updatedAt), desc(pages.id))
    .limit(limit);
}

/** Counts for the pages list tabs (one query). */
export function countPageTabs(db: Db): Promise<PostCounts> {
  return countEntries(db, pages, "page");
}

const childStatements = (db: Db, page: Page) => [
  db.insert(pageTranslations).values(page.translations.map((t) => ({ ...t, pageId: page.id }))),
];

export async function insertPage(db: Db, page: Page) {
  const { translations: _t, ...row } = page;
  await runBatch(db, [db.insert(pages).values(row), ...childStatements(db, page)]);
}

/**
 * Replaces content (translations). `before` statements run first in the same batch (the revision snapshot).
 * False when the page changed since the service read `seen` (status or `updatedAt`, e.g. a person published
 * it meanwhile): the guarded `updated_at` stops the batch and nothing is written.
 */
export function replacePageContent(db: Db, page: Page, seen: Page, before: BatchItem<"sqlite">[]) {
  return runGuarded(db, [
    ...before,
    db
      .update(pages)
      .set({ updatedAt: guardedUpdatedAt(seen, page.updatedAt) })
      .where(eq(pages.id, page.id)),
    db.delete(pageTranslations).where(eq(pageTranslations.pageId, page.id)),
    ...childStatements(db, page),
  ]);
}

type Workflow = {
  status: ContentStatus;
  publishAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
  reviewNote: ReviewNote | null;
};

/** Changes the status of the version the service read (`seen`) only. False = changed meanwhile, words too. */
export async function updateWorkflow(db: Db, seen: Pick<Page, "id" | "status" | "updatedAt">, to: Workflow) {
  const rows = await db
    .update(pages)
    .set(to)
    .where(
      and(
        eq(pages.id, seen.id),
        eq(pages.status, seen.status),
        eq(pages.updatedAt, seen.updatedAt),
        isNull(pages.trashedAt),
        // Leaving published while a concurrent set-home wins would leave a draft home page.
        to.status === "published" ? undefined : eq(pages.isHome, false),
      ),
    )
    .returning({ id: pages.id });
  return rows.length > 0;
}

/** Moves the drafts among `ids` to review with one note, in one statement. Returns the ids moved. */
export async function draftsToReview(
  db: Db,
  ids: string[],
  updatedAt: string,
  reviewNote: ReviewNote | null,
) {
  const rows = await db
    .update(pages)
    .set({ status: "in_review", publishAt: null, updatedAt, reviewNote })
    .where(and(inArray(pages.id, ids), eq(pages.status, "draft"), isNull(pages.trashedAt)))
    .returning({ id: pages.id });
  return rows.map((r) => r.id);
}

/** Makes `id` the home page and clears the flag elsewhere, in one batch. Needs a published page. */
export async function setHome(db: Db, id: string, now: string): Promise<boolean> {
  const [, rows] = await runBatch(db, [
    // Clears the old home only when the new one qualifies, so a refusal never leaves no home.
    db
      .update(pages)
      .set({ isHome: false })
      .where(
        and(
          eq(pages.isHome, true),
          ne(pages.id, id),
          sql`EXISTS (SELECT 1 FROM pages WHERE id = ${id} AND status = 'published' AND trashed_at IS NULL)`,
        ),
      ),
    db
      .update(pages)
      .set({ isHome: true, updatedAt: now })
      .where(and(eq(pages.id, id), eq(pages.status, "published"), isNull(pages.trashedAt)))
      .returning({ id: pages.id }),
  ]);
  return (rows as unknown[]).length > 0;
}

/** Moves a draft or in-review page to the trash. False = it was published or trashed meanwhile. */
export async function trashPageDraft(db: Db, id: string, now: string) {
  // One batch: the draft's guest links end with the trash, for good (ADR 0061). When nothing was trashed,
  // the page is live, scheduled or trashed already, and its links ended then.
  const [rows] = await runBatch(db, [
    db
      .update(pages)
      .set({ trashedAt: now, updatedAt: now })
      .where(and(eq(pages.id, id), isNull(pages.trashedAt), inArray(pages.status, ["draft", "in_review"])))
      .returning({ id: pages.id }),
    deleteLinksOf(db, "page", id),
  ]);
  return (rows as unknown[]).length > 0;
}

export async function untrashPage(db: Db, id: string, now: string) {
  await db.update(pages).set({ trashedAt: null, updatedAt: now }).where(eq(pages.id, id));
}
