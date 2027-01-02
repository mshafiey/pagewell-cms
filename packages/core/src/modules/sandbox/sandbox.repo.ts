import { type Brand, type BusinessProfile, SAMPLE_AUTHOR_DOMAIN } from "@pagewell/schemas";
import { and, eq, getTableColumns, inArray, like, notInArray, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { type BatchStatement, type Db, batchGuard as guard, runGuarded as write } from "../../db/db.js";
import {
  businessProfile,
  categories,
  categoryTranslations,
  guestAnswers,
  items,
  lists,
  media,
  mediaTranslations,
  menus,
  pages,
  pageTranslations,
  postPluginFields,
  posts,
  postTags,
  postTranslations,
  previewLinks,
  redirects,
  revisions,
  settings,
  siteApplied,
  siteAppliedParts,
  siteDraft,
  siteDraftStepParts,
  siteDraftSteps,
  tags,
  tagTranslations,
  themes,
  userRoles,
  users,
} from "../../db/schema/index.js";
import { allKeys } from "../media/media.rules.js";
import { clearIndexStatements, type IndexEntry, indexInsertStatements } from "../search/search.repo.js";
import type { PhotoRows } from "./sandbox.photos.js";
import type { SampleRows } from "./sandbox.rows.js";

/** The settings row that marks a sandbox (not part of `Settings`: only this module reads it). */
export const SANDBOX_KEY = "sandbox";
/** The sample's look, logo, hours and time zone. Stopping removes the row: the site has the default brand again. */
const BRAND = "brand";
/**
 * `media`: the sample photos' ids. Only these are deleted on stop and switch: a real upload that raced
 * the start (it passed `assertNoSandbox` just before) is never touched.
 */
export type SandboxState = { preset: string; startedAt: string; media: string[] };
export type SampleLoad = {
  rows: SampleRows;
  photos: PhotoRows;
  brand: Brand;
  /** The sample's Business and voice: written only when the owner has none (`sampleProfileStatement`). */
  profile: BusinessProfile;
  state: SandboxState;
  userId: string;
  /** Sample items of the plugins that are on, published. */
  items: (typeof items.$inferInsert)[];
  /** The search rows of those items, so site search finds them at once. */
  itemIndex: IndexEntry[];
};

/** What the sandbox deletes on stop, children first. Form messages are visitors' and stay; media: only the sample photos. */
const CLEARED_TABLES: SQLiteTable[] = [
  guestAnswers,
  previewLinks,
  postTags,
  postPluginFields,
  revisions,
  postTranslations,
  posts,
  pageTranslations,
  pages,
  menus,
  lists,
  items,
  themes,
  redirects,
  tagTranslations,
  tags,
  categoryTranslations,
  categories,
  siteDraftStepParts,
  siteDraftSteps,
  siteDraft,
  siteAppliedParts,
  siteApplied,
];
/** A site with a row in any of these is not empty: no sandbox and no import. */
export const CONTENT_TABLES = [
  "posts",
  "pages",
  "categories",
  "tags",
  "menus",
  "lists",
  "items",
  "media",
  "redirects",
];
const hasContent = sql.raw(CONTENT_TABLES.map((t) => `EXISTS (SELECT 1 FROM ${t})`).join(" OR "));
// No bound values: some drivers cannot batch a raw statement with parameters.
const sandboxOn = sql.raw(`EXISTS (SELECT 1 FROM settings WHERE key = '${SANDBOX_KEY}')`);
/** Some hosts bind at most 100 values in one statement. */
const MAX_PARAMS = 100;

export async function findSandbox(db: Db): Promise<SandboxState | null> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, SANDBOX_KEY));
  return (row?.value as SandboxState | undefined) ?? null;
}

export async function siteHasContent(db: Db): Promise<boolean> {
  const row = await db.get<{ n: number }>(sql`SELECT (${hasContent}) AS n`);
  return row?.n === 1;
}

/** Every storage key (original and sizes) of these sample photos. */
export async function sampleMediaKeys(db: Db, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({ key: media.key, variants: media.variants })
    .from(media)
    .where(inArray(media.id, [...ids]));
  return rows.flatMap(allKeys);
}

// Each write is one batch (one transaction) that starts with a guard: when the state changed since the
// service checked it (a second request, a post created meanwhile), the guard fails and nothing is written.

/** Loads a sample into an empty site. False when the site is no longer empty or a sandbox is on. */
export const startBatch = (db: Db, load: SampleLoad, audit: BatchStatement) =>
  write(db, [guard(db, sql`NOT ${sandboxOn} AND NOT (${hasContent})`), ...loadStatements(db, load), audit]);

/** Replaces the sample. False when the sandbox is no longer on. */
export const switchBatch = (db: Db, load: SampleLoad, audit: BatchStatement) =>
  write(db, [guard(db, sandboxOn), ...clearStatements(db), ...loadStatements(db, load), audit]);

/** Deletes the sample and the mark. False when the sandbox is no longer on. */
export const stopBatch = (db: Db, audit: BatchStatement) =>
  write(db, [guard(db, sandboxOn), ...clearStatements(db), audit]);

function clearStatements(db: Db): BatchStatement[] {
  return [
    ...CLEARED_TABLES.map((t) => db.delete(t)),
    // Sample authors, after their posts: reserved `.invalid` email, disabled, no role. Real users stay.
    db
      .delete(users)
      .where(
        and(
          like(users.email, `%${SAMPLE_AUTHOR_DOMAIN}`),
          eq(users.status, "disabled"),
          notInArray(users.id, db.select({ id: userRoles.userId }).from(userRoles)),
        ),
      ),
    ...sampleMediaStatements(db),
    clearSampleProfileStatement(db),
    ...clearIndexStatements(db),
    db.delete(settings).where(inArray(settings.key, [SANDBOX_KEY, BRAND])),
  ];
}

// The sample profile is the live row the sandbox wrote: no person (`live_updated_by` NULL) at the sandbox's
// start time. An owner's own profile, or one they edited or approved meanwhile, is never touched. An AI draft
// saved meanwhile goes with it: one approval must never make the sample's made-up business the owner's own.
const EMPTY_PROFILE = sql`'{"texts":[],"documents":[]}'`;

/** Writes the sample profile when there is no row, or no person wrote it and it is empty with no draft waiting. */
function sampleProfileStatement(db: Db, profile: BusinessProfile, at: string) {
  const live = businessProfile.live;
  return db
    .insert(businessProfile)
    .values({ id: 1, live: profile, liveUpdatedAt: at })
    .onConflictDoUpdate({
      target: businessProfile.id,
      set: { live: profile, liveUpdatedAt: at, liveUpdatedBy: null },
      setWhere: sql`${businessProfile.liveUpdatedBy} IS NULL AND ${businessProfile.draft} IS NULL
        AND json_array_length(${live}, '$.texts') = 0 AND json_array_length(${live}, '$.documents') = 0`,
    });
}

function clearSampleProfileStatement(db: Db) {
  const startedAt = sql.raw(
    `(SELECT json_extract(value, '$.startedAt') FROM settings WHERE key = '${SANDBOX_KEY}')`,
  );
  return db
    .update(businessProfile)
    .set({
      live: EMPTY_PROFILE,
      liveUpdatedAt: null,
      draft: null,
      draftUpdatedAt: null,
      draftUpdatedBy: null,
    })
    .where(
      and(
        sql`${businessProfile.liveUpdatedBy} IS NULL`,
        sql`${businessProfile.liveUpdatedAt} = ${startedAt}`,
      ),
    );
}

/** Deletes the photos listed in the sandbox state, read inside the batch (no stale list, no parameters). */
function sampleMediaStatements(db: Db) {
  const ids = sql.raw(
    `SELECT value FROM json_each((SELECT value FROM settings WHERE key = '${SANDBOX_KEY}'), '$.media')`,
  );
  return [
    db.delete(mediaTranslations).where(sql`${mediaTranslations.mediaId} IN (${ids})`),
    db.delete(media).where(sql`${media.id} IN (${ids})`),
  ];
}

/** Inserts in chunks under the bound-value limit (exported for the limit test). */
export function loadStatements(db: Db, { rows, photos, brand, profile, state, userId, ...load }: SampleLoad) {
  const at = state.startedAt;
  return [
    ...chunks(db, media, photos.media),
    ...chunks(db, mediaTranslations, photos.mediaTranslations),
    ...chunks(db, categories, rows.categories),
    ...chunks(db, categoryTranslations, rows.categoryTranslations),
    ...chunks(db, tags, rows.tags),
    ...chunks(db, tagTranslations, rows.tagTranslations),
    ...chunks(db, users, rows.users),
    ...chunks(db, posts, rows.posts),
    ...chunks(db, postTranslations, rows.postTranslations),
    ...chunks(db, postTags, rows.postTags),
    ...chunks(db, pages, rows.pages),
    ...chunks(db, pageTranslations, rows.pageTranslations),
    ...chunks(db, menus, rows.menus),
    ...chunks(db, lists, rows.lists),
    ...chunks(db, items, load.items),
    ...indexInsertStatements(db, [...rows.index, ...load.itemIndex]),
    sampleProfileStatement(db, profile, at),
    db
      .insert(settings)
      .values({ key: BRAND, value: brand, updatedAt: at, updatedBy: userId })
      .onConflictDoUpdate({ target: settings.key, set: { value: brand, updatedAt: at, updatedBy: userId } }),
    db.insert(settings).values({ key: SANDBOX_KEY, value: state, updatedAt: at, updatedBy: userId }),
  ];
}

function chunks<T extends SQLiteTable>(
  db: Db,
  table: T,
  rows: readonly T["$inferInsert"][],
): BatchStatement[] {
  const size = Math.floor(MAX_PARAMS / Object.keys(getTableColumns(table)).length);
  const out: BatchStatement[] = [];
  for (let i = 0; i < rows.length; i += size) out.push(db.insert(table).values(rows.slice(i, i + size)));
  return out;
}
