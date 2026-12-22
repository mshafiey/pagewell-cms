import { type Item, ItemDraftInputSchema, type Locale } from "@pagewell/schemas";
import { and, desc, eq, ne } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { runBatch } from "../../db/db.js";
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
import { emitLive, emitSiteChanged } from "../site-changed.js";
import { indexItem } from "./items.search.js";

declare module "../../hooks.js" {
  interface HookEvents {
    /** An item's draft was saved, or it went live or left the live site. */
    "item:afterChange": { type: string; id: string; by: string };
  }
}

/** The most items one admin list returns. */
export const ITEMS_LIST_MAX = 100;

type Row = typeof items.$inferSelect;
type Data = Record<string, unknown>;

const same = (a: Data, b: Data) => JSON.stringify(a) === JSON.stringify(b);

function toItem(row: Row): Item {
  const status = row.published === null ? "draft" : same(row.draft, row.published) ? "published" : "changed";
  const { id, type, slug, publishedAt, updatedAt } = row;
  return { id, type, locale: row.locale as Locale, slug, data: row.draft, status, publishedAt, updatedAt };
}

async function findRow(deps: SecretFreeDeps, type: ContentType, id: string): Promise<Row> {
  const [row] = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.id, id), eq(items.type, type.id)))
    .limit(1);
  if (!row) throw new AppError("not_found", `${type.label}: item not found`);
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
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.type, type.id), eq(items.locale, locale), eq(items.slug, slug), ne(items.id, id)))
    .limit(1);
  if (taken) throw new AppError("conflict", "This slug is already used", { slug: ["Already used"] });
}

async function changed(deps: SecretFreeDeps, actor: Actor, type: ContentType, id: string, action: string) {
  await recordAudit(deps, actor, { action: `item.${action}`, targetType: type.id, targetId: id });
  await deps.hooks.emit("item:afterChange", { type: type.id, id, by: actor.userId });
}

/** Slug and locale are the live address, not part of the draft: they stay while the item is live. */
function keepLiveAddress(row: Row, locale: string, slug: string) {
  if (row.published !== null && (row.locale !== locale || row.slug !== slug)) {
    throw new AppError("conflict", "This item is live: take it off the site to change its address");
  }
}

/**
 * Creates an item (no `id`) or saves a new draft of one. Drafts only: the live copy never changes
 * here, so the AI may call it when the type's `edit` permission allows (ADR 0007).
 */
export async function saveItemDraft<T>(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType<T>,
  input: unknown,
) {
  requirePermission(actor, type.edit);
  const { id, locale, slug, data } = parseOrThrow(ItemDraftInputSchema, input, "Invalid item");
  const draft = parseOrThrow(type.fields, data, `Invalid ${type.label} item`) as Data;
  const now = deps.clock.now();
  const by = actor.userId;
  const itemId = id ?? deps.ids.newId();
  const before = id ? await findRow(deps, type, id) : undefined;
  if (before) keepLiveAddress(before, locale, slug);
  else await assertMayAddContent(deps);
  const photos = newRefs(mediaRefs(draft, "data"), mediaRefs(before?.draft, "data"));
  await assertMediaExist(deps.db, actor, photos);
  await assertSlugFree(deps, type, locale, slug, itemId);
  if (id) {
    const set = { locale, slug, draft, updatedBy: by, updatedAt: now };
    await deps.db.update(items).set(set).where(eq(items.id, id));
  } else {
    const row = { id: itemId, type: type.id, locale, slug, draft, published: null, publishedAt: null };
    await deps.db
      .insert(items)
      .values({ ...row, createdBy: by, createdAt: now, updatedBy: by, updatedAt: now });
  }
  await changed(deps, actor, type, itemId, id ? "save_draft" : "create");
  return toItem(await findRow(deps, type, itemId));
}

/** People only, with the type's `publish` permission: the AI never makes anything live. */
function requirePublisher(actor: Actor, type: ContentType) {
  requirePermission(actor, type.publish);
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot publish");
}

/** Copies the draft to the live copy. Its guest preview links end in the same batch, for good. */
export async function publishItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<Item> {
  requirePublisher(actor, type);
  const row = await findRow(deps, type, id);
  const now = deps.clock.now();
  const set = { published: row.draft, publishedAt: now, updatedBy: actor.userId, updatedAt: now };
  await runBatch(deps.db, [
    deps.db.update(items).set(set).where(eq(items.id, id)),
    deleteLinksOf(deps.db, "item", id),
  ]);
  await indexItem(deps.db, type, row, row.draft);
  await changed(deps, actor, type, id, "publish");
  await emitSiteChanged(deps, "content", actor);
  const change = row.published === null ? "published" : "updated";
  await emitLive(deps, { type: type.id, ids: [id], change, by: actor.userId });
  return toItem(await findRow(deps, type, id));
}

/** Takes the item off the live site; the draft stays. */
export async function unpublishItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<Item> {
  requirePublisher(actor, type);
  const row = await findRow(deps, type, id);
  const now = deps.clock.now();
  await deps.db
    .update(items)
    .set({ published: null, publishedAt: null, updatedBy: actor.userId, updatedAt: now })
    .where(eq(items.id, id));
  await indexItem(deps.db, type, row, null);
  await changed(deps, actor, type, id, "unpublish");
  await emitSiteChanged(deps, "content", actor);
  if (row.published !== null)
    await emitLive(deps, { type: type.id, ids: [id], change: "unpublished", by: actor.userId });
  return toItem(await findRow(deps, type, id));
}

export async function getItem(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  id: string,
): Promise<Item> {
  requirePermission(actor, type.edit);
  return toItem(await findRow(deps, type, id));
}

/** Newest change first. */
export async function listItems(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  options: { locale?: Locale; limit?: number } = {},
): Promise<Item[]> {
  requirePermission(actor, type.edit);
  const limit = Math.min(Math.max(1, options.limit ?? ITEMS_LIST_MAX), ITEMS_LIST_MAX);
  const where = options.locale
    ? and(eq(items.type, type.id), eq(items.locale, options.locale))
    : eq(items.type, type.id);
  const rows = await deps.db
    .select()
    .from(items)
    .where(where)
    .orderBy(desc(items.updatedAt), desc(items.id))
    .limit(limit);
  return rows.map(toItem);
}
