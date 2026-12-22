import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { requireHumanPermission } from "../site-changed.js";
import { deleteTrashed, type TrashKind, trashedIds } from "./trash.repo.js";

// The end of the trash: a person deletes one trashed post or page for good, or empties the
// trash; a weekly job removes what sat there for `TRASH_KEEP_DAYS`. Never the AI (ADR 0007).
// Trashed rows are never live, so visitors see no change and no cache must be cleared.

/** How long a post, page or plugin item stays in the trash before the weekly job deletes it. */
export const TRASH_KEEP_DAYS = 30;
/** Rows one call deletes per kind: 90 ids stay under the 100 bound values some drivers allow. */
export const TRASH_BATCH = 90;

const DAY_MS = 86_400_000;
const PERMISSION = { post: "posts:delete", page: "pages:delete" } as const;

/** Deletes one trashed post or page for good. Not in the trash, or not there at all: refused. */
export async function deleteForever(deps: Deps, actor: Actor, kind: TrashKind, id: string): Promise<void> {
  requireHumanPermission(actor, PERMISSION[kind]);
  if ((await deleteTrashed(deps.db, kind, [id])).length === 0) {
    throw new AppError("conflict", `Only a ${kind} in the trash can be deleted for good`);
  }
  await recordAudit(deps, actor, { action: `${kind}.delete`, targetType: kind, targetId: id });
}

/**
 * Empties the trash of posts or pages, at most `batch` rows per call. `more`: some are left and
 * the caller calls again. Four queries per call.
 */
export async function emptyTrash(
  deps: Deps,
  actor: Actor,
  kind: TrashKind,
  batch = TRASH_BATCH,
): Promise<{ deleted: number; more: boolean }> {
  requireHumanPermission(actor, PERMISSION[kind]);
  const ids = await trashedIds(deps.db, kind, batch + 1);
  const gone = await deleteTrashed(deps.db, kind, ids.slice(0, batch));
  if (gone.length > 0) {
    await recordAudit(deps, actor, {
      action: `${kind}.empty_trash`,
      targetType: kind,
      meta: { count: gone.length, ids: gone },
    });
  }
  return { deleted: gone.length, more: ids.length > batch };
}

/**
 * Weekly job: what sat in the trash for `TRASH_KEEP_DAYS` goes for good, at most `batch` of each
 * kind per run (the rest waits for the next run). Three queries when nothing is old, at most twelve.
 */
export async function purgeOldTrash(
  deps: Pick<Deps, "db" | "ids" | "clock">,
  batch = TRASH_BATCH,
): Promise<number> {
  const before = new Date(Date.parse(deps.clock.now()) - TRASH_KEEP_DAYS * DAY_MS).toISOString();
  let total = 0;
  for (const kind of ["post", "page", "item"] as const) {
    const gone = await deleteTrashed(deps.db, kind, await trashedIds(deps.db, kind, batch, before));
    if (gone.length > 0) {
      await recordAudit(deps, null, {
        action: `${kind}.purge_trash`,
        targetType: kind,
        meta: { count: gone.length, ids: gone },
      });
    }
    total += gone.length;
  }
  return total;
}
