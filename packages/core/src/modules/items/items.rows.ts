import type { Item, Locale } from "@pagewell/schemas";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { type BatchStatement, batchGuardWith, runGuarded } from "../../db/db.js";
import { items } from "../../db/schema/index.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { ContentType } from "../../plugins/contract.js";
import { recordAudit } from "../audit/audit.service.js";

// What every change of an item shares: read its row, write only the version that was read, tell the others.

declare module "../../hooks.js" {
  interface HookEvents {
    /**
     * An item's draft was saved, it went live or left the live site, or a person moved it to the trash, put
     * it back or deleted it for good. Not when the weekly job deletes what sat in the trash.
     */
    "item:afterChange": { type: string; id: string; by: string };
  }
}

export type Row = typeof items.$inferSelect;
export type Data = Record<string, unknown>;

export const notFound = (type: ContentType) => new AppError("not_found", `${type.label}: item not found`);

/** Whether two versions of an item are the same, as they are stored. */
export const same = (a: Data, b: Data) => JSON.stringify(a) === JSON.stringify(b);

/** Writes answer with the row they wrote, not a new read: its `updatedAt` names the caller's own version. */
export function toItem(row: Omit<Row, "createdBy" | "createdAt" | "updatedBy" | "trashedAt">): Item {
  const status = row.published === null ? "draft" : same(row.draft, row.published) ? "published" : "changed";
  const { id, type, slug, publishedAt, updatedAt } = row;
  return { id, type, locale: row.locale as Locale, slug, data: row.draft, status, publishedAt, updatedAt };
}

/** The item, in the trash or not. */
export async function findRow(deps: SecretFreeDeps, type: ContentType, id: string): Promise<Row> {
  const [row] = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.type, type.id)))
    .limit(1);
  if (!row) throw notFound(type);
  return row;
}

/** An item somebody may change now: not in the trash. */
export async function findUsable(deps: SecretFreeDeps, type: ContentType, id: string): Promise<Row> {
  const row = await findRow(deps, type, id);
  if (row.trashedAt)
    throw new AppError("conflict", "This item is in the trash: a person must put it back first");
  return row;
}

/** The audit row and the hook of a change. */
export async function changed(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
  action: string,
  meta?: Record<string, unknown>,
) {
  await recordAudit(deps, actor, { action: `item.${action}`, targetType: type.id, targetId: id, meta });
  await deps.hooks.emit("item:afterChange", { type: type.id, id, by: actor.userId });
}

/** Changes the version of the item the service read (`seen`) only, else a conflict and nothing is written. */
export async function updateSeen(
  deps: SecretFreeDeps,
  seen: Row,
  set: Partial<Row>,
  also: readonly BatchStatement[] = [],
) {
  const version = and(
    eq(items.id, seen.id),
    eq(items.updatedAt, seen.updatedAt),
    // Two changes in one millisecond have the same time, so also: as live and as trashed as it was seen.
    seen.published ? isNotNull(items.published) : isNull(items.published),
    seen.trashedAt ? isNotNull(items.trashedAt) : isNull(items.trashedAt),
  );
  const ok = await runGuarded(deps.db, [
    batchGuardWith(deps.db, sql`EXISTS (SELECT 1 FROM ${items} WHERE ${version})`),
    deps.db.update(items).set(set).where(eq(items.id, seen.id)),
    ...also,
  ]);
  if (!ok) throw new AppError("conflict", "This item was changed meanwhile, reload and retry");
}
