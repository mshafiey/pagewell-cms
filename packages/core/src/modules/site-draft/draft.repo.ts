import type { Locale, SiteDraftStep } from "@pagewell/schemas";
import { and, desc, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { SQLiteInsertSelectQueryBuilder } from "drizzle-orm/sqlite-core";
import { batchGuardWith, type Db, runGuarded } from "../../db/db.js";
import {
  pages,
  siteApplied,
  siteAppliedParts,
  siteDraft,
  siteDraftStepParts,
  siteDraftSteps,
} from "../../db/schema/index.js";
import { partNamesOf } from "./website.repo.js";

/** Steps kept for undo: the newest 100, and fewer when they are big (a small hosted database holds 500 MB). */
const STEPS_MAX = 100;
const STEPS_SIZE_MAX = 20_000_000;

/** Keys travel as one JSON parameter: hosted SQLite allows 100 bound values per statement. */
const inKeys = (column: SQL | typeof siteDraft.key, keys: string[]) =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(keys)}))`;

/**
 * When the live part named by `key` last changed, "" when there is none. The one rule for "somebody changed the
 * website meanwhile": read with a change, compared again inside Apply.
 */
export const liveAtOf = (key: SQL) => sql<string>`coalesce(CASE
  WHEN ${key} = 'look' THEN (SELECT updated_at FROM settings WHERE "key" = 'brand')
  WHEN ${key} = 'theme' THEN (SELECT updated_at FROM themes WHERE id = 'live')
  WHEN ${key} = 'texts' THEN (SELECT max(updated_at) FROM settings WHERE "key" IN ('siteName', 'siteTexts'))
  WHEN ${key} LIKE 'menu:%' THEN (SELECT m.updated_at FROM menus m WHERE 'menu:' || m."key" || ':' || m.locale = ${key})
  WHEN ${key} LIKE 'list:%' THEN (SELECT l.updated_at FROM lists l WHERE l.id = substr(${key}, 6))
  ELSE (SELECT p.updated_at FROM pages p WHERE p.id = substr(${key}, 6)) END, '')`;

/** The time stamp of each of these live parts, in one query. */
export async function liveTimes(db: Db, keys: string[]): Promise<Map<string, string>> {
  const rows = await db.all<{ part: string; at: string }>(
    sql`SELECT j.value AS part, ${liveAtOf(sql`j.value`)} AS at FROM json_each(${JSON.stringify(keys)}) j`,
  );
  return new Map(rows.map((r) => [r.part, r.at]));
}

export const findDraftParts = (db: Db, keys: string[]) =>
  db
    .select({
      key: siteDraft.key,
      data: siteDraft.data,
      search: siteDraft.search,
      liveAt: siteDraft.liveAt,
      rev: siteDraft.rev,
      isHome: sql<number>`EXISTS (SELECT 1 FROM pages p WHERE p.id = substr(${siteDraft.key}, 6) AND p.is_home = 1)`,
    })
    .from(siteDraft)
    .where(inKeys(siteDraft.key, keys));

/** A changed page (not `except`) that already has one of these addresses in the preview. */
export async function findDraftSlugUser(db: Db, slugs: { locale: string; slug: string }[], except: string) {
  const wanted = JSON.stringify(slugs.map(({ locale, slug }) => ({ locale, slug })));
  return (
    await db.all<{ slug: string }>(sql`SELECT t.value->>'slug' AS slug
      FROM site_draft d, json_each(d.data, '$.translations') t
      WHERE d."key" LIKE 'page:%' AND d.data IS NOT NULL AND d."key" <> ${except} AND EXISTS (
        SELECT 1 FROM json_each(${wanted}) w
        WHERE w.value->>'slug' = t.value->>'slug' AND w.value->>'locale' = t.value->>'locale') LIMIT 1`)
  )[0];
}

/** The address in one language of every page changed in the preview; null = removed, or not in this language. */
export async function listDraftSlugs(db: Db, locale: Locale): Promise<Map<string, string | null>> {
  const rows = await db.all<{ id: string; slug: string | null }>(sql`SELECT substr(d."key", 6) AS id,
      (SELECT t.value->>'slug' FROM json_each(d.data, '$.translations') t WHERE t.value->>'locale' = ${locale}) AS slug
    FROM site_draft d WHERE d."key" LIKE 'page:%'`);
  return new Map(rows.map((r) => [r.id, r.slug]));
}

/** The published page served at "/", if there is one. */
export async function findHomePageId(db: Db): Promise<string | undefined> {
  const [row] = await db
    .select({ id: pages.id })
    .from(pages)
    .where(and(eq(pages.isHome, true), eq(pages.status, "published"), isNull(pages.trashedAt)));
  return row?.id;
}

/** A part this version knows. A draft kept from an older version is never shown and never stops Apply */
export const isPartKey = (key: SQL) => sql`(${key} IN ('look', 'texts', 'theme')
  OR ${key} LIKE 'menu:%' OR ${key} LIKE 'list:%' OR ${key} LIKE 'page:%')`;

/** Every changed part without its content. */
export const listDraftHeads = (db: Db) =>
  db
    .select({
      key: siteDraft.key,
      rev: siteDraft.rev,
      liveAt: siteDraft.liveAt,
      removed: sql<number>`${siteDraft.data} IS NULL`,
      liveNow: liveAtOf(sql`${siteDraft.key}`),
      names: partNamesOf(sql`${siteDraft.key}`, sql`${siteDraft.data}`),
    })
    .from(siteDraft)
    .where(isPartKey(sql`${siteDraft.key}`))
    .orderBy(siteDraft.key);

export function listSteps(db: Db): Promise<SiteDraftStep[]> {
  const { seq: _, ...columns } = stepColumns;
  return db.select(columns).from(siteDraftSteps).orderBy(desc(siteDraftSteps.seq));
}
const stepColumns = {
  seq: siteDraftSteps.seq,
  id: siteDraftSteps.id,
  label: siteDraftSteps.label,
  subject: siteDraftSteps.subject,
  changes: siteDraftSteps.changes,
  keys: siteDraftSteps.keys,
  undone: siteDraftSteps.undone,
  viaAi: siteDraftSteps.viaAi,
  createdBy: siteDraftSteps.createdBy,
  createdAt: siteDraftSteps.createdAt,
};

export const listApplied = (db: Db) =>
  db
    .select({ id: siteApplied.id, createdBy: siteApplied.createdBy, createdAt: siteApplied.createdAt })
    .from(siteApplied)
    .orderBy(desc(siteApplied.seq));

/** The newest step that counts (undo takes it), or the first undone one (redo takes it). */
const nextStepId = (undone: boolean) =>
  undone
    ? sql`(SELECT id FROM site_draft_steps WHERE undone = 1 ORDER BY seq LIMIT 1)`
    : sql`(SELECT id FROM site_draft_steps WHERE undone = 0 ORDER BY seq DESC LIMIT 1)`;

export async function findNextStep(db: Db, undone: boolean) {
  const [step] = await db
    .select(stepColumns)
    .from(siteDraftSteps)
    .where(eq(siteDraftSteps.id, nextStepId(undone)));
  return step;
}

/** True while `step` is the newest step that counts: nothing was added or undone since it was seen. */
export const isNewestStep = (step: string) => sql`${nextStepId(false)} = ${step}`;

/** True while each part still has the `rev` the service read ("" = not in the preview). */
const revsAre = (revs: Record<string, string>) =>
  sql`NOT EXISTS (SELECT 1 FROM json_each(${JSON.stringify(revs)}) j
    LEFT JOIN site_draft d ON d."key" = j."key" WHERE coalesce(d.rev, '') <> j.value)`;

const copySide = (db: Db, step: string, side: "before" | "after", keys: string[]) =>
  db.insert(siteDraftStepParts).select(
    db
      .select({
        stepId: sql<string>`${step}`.as("step_id"),
        side: sql<"before" | "after">`${side}`.as("side"),
        key: siteDraft.key,
        data: siteDraft.data,
        search: siteDraft.search,
        liveAt: siteDraft.liveAt,
      })
      .from(siteDraft)
      .where(inKeys(siteDraft.key, keys)),
  );

export type DraftRow = { key: string; data: string | null; search: string | null; liveAt: string };

/** New rows from the server. */
export const rowsFrom = (db: Db, rows: DraftRow[], rev: string) =>
  db
    .select({
      key: sql<string>`j.value->>'key'`.as("key"),
      data: sql<string | null>`j.value->>'data'`.as("data"),
      search: sql<string | null>`j.value->>'search'`.as("search"),
      liveAt: sql<string>`j.value->>'liveAt'`.as("live_at"),
      rev: sql<string>`${rev}`.as("rev"),
    })
    .from(sql`json_each(${JSON.stringify(rows)}) j`);

export type NewStep = Omit<SiteDraftStep, "undone">;

/**
 * Writes one step: the parts of `step.keys` become `source` (a part that is not in it leaves the preview), and
 * both sides are kept for undo and redo. False = a part changed since `revs` was read; nothing is written.
 */
export function writeStep(
  db: Db,
  step: NewStep,
  source: SQLiteInsertSelectQueryBuilder<typeof siteDraft>,
  revs: Record<string, string>,
) {
  const statements: BatchItem<"sqlite">[] = [
    batchGuardWith(db, revsAre(revs)),
    db.insert(siteDraftSteps).values(step),
    copySide(db, step.id, "before", step.keys),
    db.delete(siteDraft).where(inKeys(siteDraft.key, step.keys)),
    db.insert(siteDraft).select(source),
    copySide(db, step.id, "after", step.keys),
    db
      .update(siteDraftSteps)
      .set({
        bytes: sql`(SELECT coalesce(sum(coalesce(length(data), 0) + coalesce(length(search), 0)), 0)
          FROM site_draft_step_parts WHERE step_id = ${step.id})`,
      })
      .where(eq(siteDraftSteps.id, step.id)),
    // A new step ends the redo, and the oldest steps go when there are too many or they are too big.
    db.delete(siteDraftSteps).where(sql`${siteDraftSteps.undone} = 1 OR ${siteDraftSteps.seq} IN (
      SELECT seq FROM (SELECT seq, row_number() OVER w AS n, sum(bytes) OVER w AS size
        FROM site_draft_steps WHERE undone = 0 WINDOW w AS (ORDER BY seq DESC))
      WHERE n > ${STEPS_MAX} OR (n > 1 AND size > ${STEPS_SIZE_MAX}))`),
  ];
  return runGuarded(db, statements);
}

/** Undo (`undone` true) or redo one step. False = it is no longer the next one. */
export function moveStep(db: Db, step: { id: string; keys: string[] }, undone: boolean, rev: string) {
  const side = undone ? "before" : "after";
  return runGuarded(db, [
    batchGuardWith(db, sql`${nextStepId(!undone)} = ${step.id}`),
    db.delete(siteDraft).where(inKeys(siteDraft.key, step.keys)),
    db.insert(siteDraft).select(
      db
        .select({
          key: siteDraftStepParts.key,
          data: siteDraftStepParts.data,
          search: siteDraftStepParts.search,
          liveAt: siteDraftStepParts.liveAt,
          rev: sql<string>`${rev}`.as("rev"),
        })
        .from(siteDraftStepParts)
        .where(and(eq(siteDraftStepParts.stepId, step.id), eq(siteDraftStepParts.side, side))),
    ),
    db.update(siteDraftSteps).set({ undone }).where(eq(siteDraftSteps.id, step.id)),
  ]);
}

/** The keys of every part that this Apply or a later one changed. */
export async function appliedKeysSince(db: Db, id: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ key: siteAppliedParts.key })
    .from(siteAppliedParts)
    .innerJoin(siteApplied, eq(siteApplied.id, siteAppliedParts.appliedId))
    .where(sql`${siteApplied.seq} >= (SELECT seq FROM site_applied WHERE id = ${id})`);
  return rows.map((r) => r.key);
}

/**
 * The parts as they were before that Apply: for each one the oldest value since then. A part that did not exist
 * then and is gone now needs nothing.
 */
export function partsBeforeApply(db: Db, id: string, rev: string) {
  const now = liveAtOf(sql`${siteAppliedParts.key}`);
  return db
    .select({
      key: siteAppliedParts.key,
      data: siteAppliedParts.data,
      search: siteAppliedParts.search,
      liveAt: now.as("live_at"),
      rev: sql<string>`${rev}`.as("rev"),
    })
    .from(siteAppliedParts)
    .innerJoin(siteApplied, eq(siteApplied.id, siteAppliedParts.appliedId))
    .where(
      sql`${siteApplied.seq} = (SELECT min(a.seq) FROM site_applied a JOIN site_applied_parts p ON p.applied_id = a.id
        WHERE p."key" = ${siteAppliedParts.key} AND a.seq >= (SELECT seq FROM site_applied WHERE id = ${id}))
        AND NOT (${siteAppliedParts.data} IS NULL AND ${now} = '')`,
    );
}
