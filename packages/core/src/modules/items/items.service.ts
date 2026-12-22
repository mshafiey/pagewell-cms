import { type Item, ItemDraftInputSchema, type Locale } from "@pagewell/schemas";
import { and, desc, eq, isNotNull, isNull, ne, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { type BatchStatement, batchGuardWith, runGuarded } from "../../db/db.js";
import { items } from "../../db/schema/index.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import type { ContentType } from "../../plugins/contract.js";
import { parseOrThrow } from "../../plugins/parse.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { assertMediaExist, mediaRefs, newRefs } from "../media/media.refs.js";
import { deleteLinksOf } from "../preview-links/preview-links.repo.js";
import { assertBaseRevision, LOOK_AGAIN, readAgain } from "../revision-check.js";
import { emitLive, emitSiteChanged } from "../site-changed.js";
import { assertMayGoLive, assertServerFields, draftToSave } from "./items.rules.js";
import { indexItem } from "./items.search.js";

declare module "../../hooks.js" {
  interface HookEvents {
    /**
     * An item's draft was saved, it went live or left the live site, or a person moved it to the trash, put
     * it back or deleted it for good. Not when the weekly job deletes what sat in the trash.
     */
    "item:afterChange": { type: string; id: string; by: string };
  }
}

/** The most items one admin list returns. */
export const ITEMS_LIST_MAX = 100;

type Row = typeof items.$inferSelect;
type Data = Record<string, unknown>;

const notFound = (type: ContentType) => new AppError("not_found", `${type.label}: item not found`);

const same = (a: Data, b: Data) => JSON.stringify(a) === JSON.stringify(b);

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
async function findUsable(deps: SecretFreeDeps, type: ContentType, id: string): Promise<Row> {
  const row = await findRow(deps, type, id);
  if (row.trashedAt)
    throw new AppError("conflict", "This item is in the trash: a person must put it back first");
  return row;
}

async function assertSlugFree(
  deps: SecretFreeDeps,
  type: ContentType,
  locale: string,
  slug: string,
  id: string,
) {
  const [taken] = await deps.db
    .select({ trashedAt: items.trashedAt })
    .from(items)
    .where(and(eq(items.type, type.id), eq(items.locale, locale), eq(items.slug, slug), ne(items.id, id)))
    .limit(1);
  if (taken?.trashedAt)
    throw new AppError("conflict", "An item in the trash uses this slug: delete it there or pick another", {
      slug: ["Used by an item in the trash"],
    });
  if (taken) throw new AppError("conflict", "This slug is already used", { slug: ["Already used"] });
}

/** The audit row and the hook of a change. */
export async function changed(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
  action: string,
) {
  await recordAudit(deps, actor, { action: `item.${action}`, targetType: type.id, targetId: id });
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

/** Slug and locale are the live address, not part of the draft: they stay while the item is live. */
function keepLiveAddress(row: Row, locale: string, slug: string) {
  if (row.published !== null && (row.locale !== locale || row.slug !== slug)) {
    throw new AppError("conflict", "This item is live: take it off the site to change its address");
  }
}

/**
 * Creates an item (no `id`) or saves a new draft of one. Drafts only: the live copy never changes
 * here, so the AI may call it when the type's `edit` permission allows (ADR 0007). `baseRevision` = the
 * `updatedAt` the caller read: changed since → conflict, nothing saved (ADR 0072). The type's `serverFields`
 * in `input` are ignored; plugin code writes them with `server`, never for the AI (ADR 0080).
 */
export async function saveItemDraft<T>(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType<T>,
  input: unknown,
  server?: Partial<T>,
) {
  requirePermission(actor, type.edit);
  if (server) assertServerFields(actor, type, server);
  const { id, locale, slug, data, baseRevision } = parseOrThrow(ItemDraftInputSchema, input, "Invalid item");
  const now = deps.clock.now();
  const by = actor.userId;
  const itemId = id ?? deps.ids.newId();
  const before = id ? await findUsable(deps, type, id) : undefined;
  if (before) {
    assertBaseRevision(before.updatedAt, baseRevision, readAgain("item"));
    keepLiveAddress(before, locale, slug);
  } else await assertMayAddContent(deps);
  const draft = await draftToSave(type, data, before?.draft, server);
  const photos = newRefs(mediaRefs(draft, "data"), mediaRefs(before?.draft, "data"));
  await assertMediaExist(deps.db, actor, photos);
  await assertSlugFree(deps, type, locale, slug, itemId);
  const set = { locale, slug, draft, updatedBy: by, updatedAt: now };
  const made = { id: itemId, type: type.id, published: null, publishedAt: null };
  if (before) await updateSeen(deps, before, set);
  else await deps.db.insert(items).values({ ...made, ...set, createdBy: by, createdAt: now });
  await changed(deps, actor, type, itemId, id ? "save_draft" : "create");
  return toItem({ ...(before ?? made), ...set });
}

/** People only, with the type's `publish` permission: the AI never makes anything live or deletes it. */
export function requirePublisher(actor: Actor, type: ContentType) {
  requirePermission(actor, type.publish);
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot publish or delete");
}

/**
 * Copies the draft to the live copy. Its guest preview links end in the same batch, for good.
 * `baseRevision` = the `updatedAt` of the draft the caller checked: changed since → conflict, nothing
 * goes live (ADR 0072). The type's `checkPublish` may refuse exactly the draft that would go live (ADR 0080).
 */
export async function publishItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
  baseRevision?: string,
): Promise<Item> {
  requirePublisher(actor, type);
  const row = await findUsable(deps, type, id);
  assertBaseRevision(row.updatedAt, baseRevision, LOOK_AGAIN);
  await assertMayGoLive(deps, actor, type, toItem(row));
  const now = deps.clock.now();
  const set = { published: row.draft, publishedAt: now, updatedBy: actor.userId, updatedAt: now };
  await updateSeen(deps, row, set, [deleteLinksOf(deps.db, "item", id)]);
  await indexItem(deps.db, type, row, row.draft);
  await changed(deps, actor, type, id, "publish");
  await emitSiteChanged(deps, "content", actor);
  const change = row.published === null ? "published" : "updated";
  await emitLive(deps, { type: type.id, ids: [id], change, by: actor.userId });
  return toItem({ ...row, ...set });
}

/** Takes the item off the live site; the draft stays. */
export async function unpublishItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<Item> {
  requirePublisher(actor, type);
  const row = await findUsable(deps, type, id);
  const now = deps.clock.now();
  const set = { published: null, publishedAt: null, updatedBy: actor.userId, updatedAt: now };
  await updateSeen(deps, row, set);
  await indexItem(deps.db, type, row, null);
  await changed(deps, actor, type, id, "unpublish");
  await emitSiteChanged(deps, "content", actor);
  if (row.published !== null)
    await emitLive(deps, { type: type.id, ids: [id], change: "unpublished", by: actor.userId });
  return toItem({ ...row, ...set });
}

/** One item; in the trash it is not found, as for the list. */
export async function getItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<Item> {
  requirePermission(actor, type.edit);
  const row = await findRow(deps, type, id);
  if (row.trashedAt) throw notFound(type);
  return toItem(row);
}

/** Newest change first, without the trash. */
export async function listItems(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  options: { locale?: Locale; limit?: number } = {},
): Promise<Item[]> {
  requirePermission(actor, type.edit);
  const limit = Math.min(Math.max(1, options.limit ?? ITEMS_LIST_MAX), ITEMS_LIST_MAX);
  const locale = options.locale && eq(items.locale, options.locale);
  const rows = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.type, type.id), isNull(items.trashedAt), locale))
    .orderBy(desc(items.updatedAt), desc(items.id))
    .limit(limit);
  return rows.map(toItem);
}
