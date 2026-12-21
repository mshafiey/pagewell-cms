import type { Page, Post } from "@pagewell/schemas";
import { and, asc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { type Db, runBatch } from "../db/db.js";
import { pages, posts } from "../db/schema/index.js";
import type { Deps } from "../deps.js";
import { insertAuditRowsStatements } from "./audit/audit.repo.js";
import { auditRow } from "./audit/audit.service.js";
import { siteVersionBump } from "./live/site-version.js";
import { loadPages } from "./pages/pages.repo.js";
import { loadPosts } from "./posts/posts.repo.js";
import { indexRows, listsOn } from "./search/search.index.js";
import { replaceIndexStatements } from "./search/search.repo.js";
import { emitLive } from "./site-changed.js";

/** At most this many posts and this many pages go live per run, so a run stays far below 50 queries. */
export const DUE_PER_RUN = 20;

type Kind = "post" | "page";
const tableOf = (kind: Kind) => (kind === "post" ? posts : pages);

const dueNow = (kind: Kind, now: string) => {
  const t = tableOf(kind);
  return and(eq(t.status, "scheduled"), lte(t.publishAt, now), isNull(t.trashedAt));
};

/** Up to `limit` scheduled items whose time has come, oldest time first (one indexed query). */
async function listDueIds(db: Db, kind: Kind, now: string, limit: number): Promise<string[]> {
  const t = tableOf(kind);
  const rows = await db
    .select({ id: t.id })
    .from(t)
    .where(dueNow(kind, now))
    .orderBy(asc(t.publishAt))
    .limit(limit);
  return rows.map((r) => r.id);
}

/**
 * Batch statement: these items go live if they are still due. `publishedAt` keeps the first
 * go-live time, else the scheduled time (SQLite reads the old `publish_at` before it is cleared).
 */
function publishDueStatement(db: Db, kind: Kind, ids: string[], now: string) {
  const t = tableOf(kind);
  return db
    .update(t)
    .set({
      status: "published",
      publishAt: null,
      publishedAt: sql`coalesce(${t.publishedAt}, ${t.publishAt})`,
      updatedAt: now,
    })
    .where(and(inArray(t.id, ids), dueNow(kind, now)));
}

const load = (db: Db, kind: Kind, ids: string[]): Promise<(Post | Page)[]> =>
  kind === "post" ? loadPosts(db, ids) : loadPages(db, ids);

/**
 * The batch for one kind: status, an audit row per item and their search rows, in a few
 * multi-row statements, so the count does not grow with the number of items.
 */
async function dueStatements(
  deps: Pick<Deps, "db" | "ids" | "clock">,
  kind: Kind,
  ids: string[],
  now: string,
) {
  const live = (await load(deps.db, kind, ids)).map((item) => ({ ...item, status: "published" as const }));
  const lists = await listsOn(deps.db, live);
  return [
    publishDueStatement(deps.db, kind, ids, now),
    ...insertAuditRowsStatements(
      deps.db,
      ids.map((id) =>
        auditRow(deps, null, {
          action: `${kind}.transition`,
          targetType: kind,
          targetId: id,
          meta: { from: "scheduled", to: "published" },
        }),
      ),
    ),
    ...replaceIndexStatements(
      deps.db,
      live.map((item) => ({ type: kind, id: item.id, rows: indexRows(item, lists) })),
    ),
  ];
}

/**
 * The frequent job: scheduled posts and pages whose time has come go live, done by the system.
 * 2 queries when none is due. Everything goes in ONE batch (status, audit rows, search rows and
 * one site version bump), so a failed run changes nothing and the next run tries again; a second
 * run at the same time finds nothing due. Emits `content:afterPublish` per item (`by: "system"`);
 * the search and version listeners skip those events, because the batch already did that work.
 * About 22 queries for a full run of posts and pages with a webhook set (red line: under 50).
 */
export async function publishDueContent(deps: Pick<Deps, "db" | "ids" | "clock" | "hooks">): Promise<number> {
  const now = deps.clock.now();
  const [postIds, pageIds] = await Promise.all([
    listDueIds(deps.db, "post", now, DUE_PER_RUN),
    listDueIds(deps.db, "page", now, DUE_PER_RUN),
  ]);
  if (postIds.length + pageIds.length === 0) return 0;
  const parts = [
    ...(postIds.length ? await dueStatements(deps, "post", postIds, now) : []),
    ...(pageIds.length ? await dueStatements(deps, "page", pageIds, now) : []),
  ];
  await runBatch(deps.db, [...parts, siteVersionBump(deps.db, now)]);
  for (const id of postIds) await deps.hooks.emit("content:afterPublish", { type: "post", id, by: "system" });
  for (const id of pageIds) await deps.hooks.emit("content:afterPublish", { type: "page", id, by: "system" });
  if (postIds.length) await emitLive(deps, { type: "post", ids: postIds, change: "published", by: "system" });
  if (pageIds.length) await emitLive(deps, { type: "page", ids: pageIds, change: "published", by: "system" });
  return postIds.length + pageIds.length;
}
