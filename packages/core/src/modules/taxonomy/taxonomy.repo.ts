import type { Category, Tag, TermTranslation } from "@pagewell/schemas";
import { and, asc, eq, getTableColumns, ne, or } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { type BatchStatement, type Db, runBatch } from "../../db/db.js";
import { categories, categoryTranslations, posts, tags, tagTranslations } from "../../db/schema/index.js";
import { mainFirst, mainLocale } from "../main-first.js";

type Row = { locale: string; name: string; slug: string; description: string | null; main: string | null };

const toTranslations = (rows: Row[]) =>
  mainFirst(
    rows.map(({ locale, name, slug, description }) => ({
      locale,
      name,
      slug,
      description: description ?? undefined,
    })),
    rows[0]?.main,
  ) as TermTranslation[];

/** All categories (2 queries). A site has tens, not thousands, so no paging. */
export async function listCategories(db: Db): Promise<Category[]> {
  const [rows, trs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.id)),
    db.select({ ...getTableColumns(categoryTranslations), main: mainLocale }).from(categoryTranslations),
  ]);
  return rows.map((r) => ({
    ...r,
    translations: toTranslations(trs.filter((t) => t.categoryId === r.id)),
  })) as Category[];
}

export async function listTags(db: Db): Promise<Tag[]> {
  const [rows, trs] = await Promise.all([
    db.select().from(tags).orderBy(asc(tags.id)),
    db.select({ ...getTableColumns(tagTranslations), main: mainLocale }).from(tagTranslations),
  ]);
  return rows.map((r) => ({
    ...r,
    translations: toTranslations(trs.filter((t) => t.tagId === r.id)),
  })) as Tag[];
}

export async function findTag(db: Db, id: string): Promise<Tag | undefined> {
  const [row] = await db.select().from(tags).where(eq(tags.id, id));
  if (!row) return undefined;
  const trs = await db
    .select({ ...getTableColumns(tagTranslations), main: mainLocale })
    .from(tagTranslations)
    .where(eq(tagTranslations.tagId, id));
  return { id, translations: toTranslations(trs) };
}

const pair = (locale: AnySQLiteColumn, slug: AnySQLiteColumn, t: TermTranslation[]) =>
  or(...t.map((x) => and(eq(locale, x.locale), eq(slug, x.slug))));

/** A slug already used by another category (same locale). */
export async function categorySlugTaken(db: Db, t: TermTranslation[], exceptId?: string) {
  const rows = await db
    .select({ id: categoryTranslations.categoryId })
    .from(categoryTranslations)
    .where(
      and(
        pair(categoryTranslations.locale, categoryTranslations.slug, t),
        exceptId ? ne(categoryTranslations.categoryId, exceptId) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function tagSlugTaken(db: Db, t: TermTranslation[], exceptId?: string) {
  const rows = await db
    .select({ id: tagTranslations.tagId })
    .from(tagTranslations)
    .where(
      and(
        pair(tagTranslations.locale, tagTranslations.slug, t),
        exceptId ? ne(tagTranslations.tagId, exceptId) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

const categoryChildren = (db: Db, id: string, t: TermTranslation[]) =>
  t.map((x) => db.insert(categoryTranslations).values({ categoryId: id, ...x }));

const tagChildren = (db: Db, id: string, t: TermTranslation[]) =>
  t.map((x) => db.insert(tagTranslations).values({ tagId: id, ...x }));

// `audit`: the audit row, written in the same batch so neither is stored alone.

export async function insertCategory(db: Db, c: Category, audit: BatchStatement) {
  await runBatch(db, [
    audit,
    db.insert(categories).values({ id: c.id, parentId: c.parentId, icon: c.icon, color: c.color }),
    ...categoryChildren(db, c.id, c.translations),
  ]);
}

export async function replaceCategory(db: Db, c: Category, audit: BatchStatement) {
  await runBatch(db, [
    audit,
    db
      .update(categories)
      .set({ parentId: c.parentId, icon: c.icon, color: c.color })
      .where(eq(categories.id, c.id)),
    db.delete(categoryTranslations).where(eq(categoryTranslations.categoryId, c.id)),
    ...categoryChildren(db, c.id, c.translations),
  ]);
}

export async function deleteCategory(db: Db, id: string, audit: BatchStatement) {
  await runBatch(db, [
    audit,
    db.update(posts).set({ categoryId: null }).where(eq(posts.categoryId, id)),
    db.delete(categories).where(eq(categories.id, id)),
  ]);
}

export async function insertTag(db: Db, t: Tag, audit: BatchStatement) {
  await runBatch(db, [audit, db.insert(tags).values({ id: t.id }), ...tagChildren(db, t.id, t.translations)]);
}

export async function replaceTag(db: Db, t: Tag, audit: BatchStatement) {
  await runBatch(db, [
    audit,
    db.delete(tagTranslations).where(eq(tagTranslations.tagId, t.id)),
    ...tagChildren(db, t.id, t.translations),
  ]);
}

export async function deleteTag(db: Db, id: string, audit: BatchStatement) {
  await runBatch(db, [audit, db.delete(tags).where(eq(tags.id, id))]);
}
