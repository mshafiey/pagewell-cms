import type { Item } from "@pagewell/schemas";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { items } from "../../db/schema/index.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { ContentType } from "../../plugins/contract.js";
import { closeItemNote } from "../business/ai-notes.repo.js";
import { deleteLinksOf } from "../preview-links/preview-links.repo.js";
import { deleteTrashed } from "../trash/trash.repo.js";
import { changed, findRow, toItem, updateSeen } from "./items.rows.js";
import { ITEMS_LIST_MAX, requirePublisher } from "./items.service.js";

// The trash for plugin items (ADR 0077): as for posts, only an item that is not live goes there, it keeps
// its slug, and the weekly job deletes it after `TRASH_KEEP_DAYS`. People with the type's `publish`
// permission only, never the AI. A trashed item is never live, so visitors see no change.

/** Moves an item that is not live to the trash. Its guest preview links end, for good, and its open AI note is done. */
export async function trashItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<void> {
  requirePublisher(actor, type);
  const row = await findRow(deps, type, id);
  if (row.trashedAt) return;
  if (row.published !== null)
    throw new AppError("conflict", "This item is live: take it off the site before you move it to the trash");
  const now = deps.clock.now();
  const set = { trashedAt: now, updatedBy: actor.userId, updatedAt: now };
  await updateSeen(deps, row, set, [
    deleteLinksOf(deps.db, "item", id),
    closeItemNote(deps.db, id, now, actor.userId),
  ]);
  await changed(deps, actor, type, id, "trash");
}

/** Puts an item back from the trash, as the draft it was. */
export async function restoreItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<void> {
  requirePublisher(actor, type);
  const row = await findRow(deps, type, id);
  if (!row.trashedAt) return;
  await updateSeen(deps, row, { trashedAt: null, updatedBy: actor.userId, updatedAt: deps.clock.now() });
  await changed(deps, actor, type, id, "restore");
}

/** Deletes an item in the trash for good, with its guests' answers. */
export async function deleteItemForever(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<void> {
  requirePublisher(actor, type);
  await findRow(deps, type, id);
  if ((await deleteTrashed(deps.db, "item", [id])).length === 0)
    throw new AppError("conflict", "Only an item in the trash can be deleted for good");
  await changed(deps, actor, type, id, "delete");
}

/** The items of a type in the trash, the last trashed first (at most `ITEMS_LIST_MAX`). */
export async function listTrashedItems(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
): Promise<Item[]> {
  requirePublisher(actor, type);
  const rows = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.type, type.id), isNotNull(items.trashedAt)))
    .orderBy(desc(items.trashedAt), desc(items.id))
    .limit(ITEMS_LIST_MAX);
  return rows.map(toItem);
}
