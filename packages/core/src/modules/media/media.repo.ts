import type { Media, MediaVariantWidth } from "@pagewell/schemas";
import { and, asc, desc, eq, exists, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from "drizzle-orm";
import { type Db, runBatch } from "../../db/db.js";
import { media, mediaTranslations } from "../../db/schema/index.js";

const columns = {
  id: media.id,
  key: media.key,
  filename: media.filename,
  mimeType: media.mimeType,
  size: media.size,
  width: media.width,
  height: media.height,
  variants: media.variants,
  uploadedBy: media.uploadedBy,
  createdAt: media.createdAt,
};

type Row = Omit<Media, "alt">;

/** Adds alt texts (sorted by locale) and sorts variant widths: one query for any number of rows. */
async function withAlt(db: Db, rows: Row[]): Promise<Media[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const alts = await db.select().from(mediaTranslations).where(inArray(mediaTranslations.mediaId, ids));
  return rows.map((r) => ({
    ...r,
    variants: [...r.variants].sort((x, y) => x - y),
    alt: alts
      .filter((a) => a.mediaId === r.id)
      .map(({ locale, alt }) => ({ locale, alt }))
      .sort((x, y) => x.locale.localeCompare(y.locale)) as Media["alt"],
  }));
}

/**
 * The file name or an alt text (any language) contains `search`. `instr`, not LIKE: hosted SQLite may refuse a LIKE pattern
 * over 50 bytes, and nothing needs escaping. `lower` folds A–Z only.
 */
function nameOrAltHas(db: Db, search: string) {
  const has = (column: unknown) => sql`instr(lower(${column}), lower(${search})) > 0`;
  const inAlt = db
    .select({ one: sql`1` })
    .from(mediaTranslations)
    .where(and(eq(mediaTranslations.mediaId, media.id), has(mediaTranslations.alt)));
  return or(has(media.filename), exists(inAlt));
}

/** Live (not deleted) media, newest first: 2 queries. */
export async function listMediaRows(
  db: Db,
  limit: number,
  beforeId?: string,
  search?: string,
): Promise<Media[]> {
  const rows = await db
    .select(columns)
    .from(media)
    .where(
      and(
        isNull(media.deletedAt),
        beforeId ? lt(media.id, beforeId) : undefined,
        search ? nameOrAltHas(db, search) : undefined,
      ),
    )
    .orderBy(desc(media.id))
    .limit(limit);
  return withAlt(db, rows);
}

/** Live photos in the order they were stored, after `afterId`: for the job that makes missing copies. One query. */
export async function listPhotosAfter(db: Db, afterId: string, limit: number): Promise<Row[]> {
  return db
    .select(columns)
    .from(media)
    .where(and(isNull(media.deletedAt), ne(media.mimeType, "application/pdf"), gt(media.id, afterId)))
    .orderBy(asc(media.id))
    .limit(limit);
}

/** One live media item, or undefined when missing or deleted. */
export async function findMedia(db: Db, id: string): Promise<Media | undefined> {
  const rows = await db
    .select(columns)
    .from(media)
    .where(and(eq(media.id, id), isNull(media.deletedAt)));
  return (await withAlt(db, rows))[0];
}

/**
 * The oldest live media with these exact bytes (hash set by AI uploads), or undefined. Ids sort by time.
 * Two uploads at the same moment can both be saved (no unique index: deleted rows keep their hash).
 */
export async function findMediaByHash(db: Db, contentHash: string): Promise<Media | undefined> {
  const rows = await db
    .select(columns)
    .from(media)
    .where(and(eq(media.contentHash, contentHash), isNull(media.deletedAt)))
    .orderBy(media.id)
    .limit(1);
  return (await withAlt(db, rows))[0];
}

const altRows = (m: Pick<Media, "id" | "alt">) => m.alt.map((a) => ({ mediaId: m.id, ...a }));

export async function insertMedia(db: Db, m: Media, contentHash: string | null = null) {
  const { alt: _alt, ...row } = m;
  await runBatch(db, [
    db.insert(media).values({ ...row, contentHash }),
    ...(m.alt.length > 0 ? [db.insert(mediaTranslations).values(altRows(m))] : []),
  ]);
}

export async function replaceAlt(db: Db, m: Pick<Media, "id" | "alt">) {
  await runBatch(db, [
    db.delete(mediaTranslations).where(eq(mediaTranslations.mediaId, m.id)),
    ...(m.alt.length > 0 ? [db.insert(mediaTranslations).values(altRows(m))] : []),
  ]);
}

export async function renameMedia(db: Db, id: string, filename: string) {
  await db.update(media).set({ filename }).where(eq(media.id, id));
}

/**
 * A new file under the same id. The stored sizes start again (the browser sends them after this) and
 * the content hash is cleared, so the old bytes uploaded again are a new file. False when the row is gone.
 */
export async function replaceMediaRow(db: Db, m: Row): Promise<boolean> {
  const { id, filename: _name, ...file } = m;
  const rows = await db
    .update(media)
    .set({ ...file, variantBytes: 0, contentHash: null })
    .where(and(eq(media.id, id), isNull(media.deletedAt)))
    .returning({ id: media.id });
  return rows.length > 0;
}

const hasWidth = (width: MediaVariantWidth) =>
  sql`exists (select 1 from json_each(${media.variants}) where value = ${width})`;

/**
 * Claims a width before its file is stored, in one conditional statement, so a width is written once
 * even with parallel requests. False when it is already taken, the media is gone, or its file was
 * replaced meanwhile (`key` is the file the copy was made from). `bytes` is the copy's size: the quota
 * counts what is stored.
 */
export async function claimVariantWidth(
  db: Db,
  { id, key }: Pick<Media, "id" | "key">,
  width: MediaVariantWidth,
  bytes: number,
): Promise<boolean> {
  const rows = await db
    .update(media)
    .set({
      variants: sql`json_insert(${media.variants}, '$[#]', ${width})`,
      variantBytes: sql`${media.variantBytes} + ${bytes}`,
    })
    .where(and(eq(media.id, id), eq(media.key, key), isNull(media.deletedAt), sql`not ${hasWidth(width)}`))
    .returning({ id: media.id });
  return rows.length > 0;
}

/** Undoes a claim when storing the file failed. Not on a row whose file was replaced meanwhile. */
export async function releaseVariantWidth(
  db: Db,
  { id, key }: Pick<Media, "id" | "key">,
  width: MediaVariantWidth,
  bytes: number,
) {
  const rest = sql`(select json_group_array(value) from json_each(${media.variants}) where value != ${width})`;
  await db
    .update(media)
    .set({ variants: rest, variantBytes: sql`max(0, ${media.variantBytes} - ${bytes})` })
    .where(and(eq(media.id, id), eq(media.key, key)));
}

/** False when the row is missing or already deleted. */
export async function softDeleteMedia(db: Db, id: string, now: string): Promise<boolean> {
  const rows = await db
    .update(media)
    .set({ deletedAt: now })
    .where(and(eq(media.id, id), isNull(media.deletedAt)))
    .returning({ id: media.id });
  return rows.length > 0;
}

/** Media deleted before `cutoff`, oldest first (capped per run). */
export async function listPurgeable(db: Db, cutoff: string, limit: number) {
  return db
    .select({ id: media.id, key: media.key, variants: media.variants })
    .from(media)
    .where(and(isNotNull(media.deletedAt), lt(media.deletedAt, cutoff)))
    .orderBy(media.deletedAt)
    .limit(limit);
}

/** Alt texts go by cascade; post covers are set to null by the foreign key. */
export async function deleteMediaRows(db: Db, ids: string[]) {
  if (ids.length > 0) await db.delete(media).where(inArray(media.id, ids));
}

/**
 * Bytes in storage by this site's media (deleted rows too, until purged) and by one person since `since`.
 * A photo counts with the bytes of its copies (`variant_bytes`). One query.
 */
export async function mediaUsage(db: Db, userId: string, since: string) {
  const bytes = sql<number>`${media.size} + ${media.variantBytes}`;
  const [row] = await db
    .select({
      total: sql<number>`coalesce(sum(${bytes}), 0)`,
      recentByUser: sql<number>`coalesce(sum(case when ${media.uploadedBy} = ${userId} and ${media.createdAt} >= ${since} then ${bytes} end), 0)`,
    })
    .from(media);
  return { total: Number(row?.total ?? 0), recentByUser: Number(row?.recentByUser ?? 0) };
}
