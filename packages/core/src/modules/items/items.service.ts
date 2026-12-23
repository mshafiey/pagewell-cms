import { type Item, ItemDraftInputSchema, type Locale } from "@pagewell/schemas";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { items } from "../../db/schema/index.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import type { ContentType } from "../../plugins/contract.js";
import { parseOrThrow } from "../../plugins/parse.js";
import { assertMayAddContent } from "../content-guard.js";
import { assertMediaExist, mediaRefs, newRefs } from "../media/media.refs.js";
import { revisionStatements } from "../posts/revisions.repo.js";
import { deleteLinksOf } from "../preview-links/preview-links.repo.js";
import { assertBaseRevision, LOOK_AGAIN, readAgain } from "../revision-check.js";
import { emitLive, emitSiteChanged } from "../site-changed.js";
import {
  changed,
  type Data,
  findRow,
  findUsable,
  notFound,
  type Row,
  toItem,
  updateSeen,
} from "./items.rows.js";
import { assertMayGoLive, assertServerFields, draftToSave, sameJson } from "./items.rules.js";
import { indexItem } from "./items.search.js";

/** The most items one admin list returns. */
export const ITEMS_LIST_MAX = 100;
/** Under the 100 bound values some drivers allow. */
export const ITEMS_BY_ID_MAX = 90;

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

/** Slug and locale are the live address, not part of the draft: they stay while the item is live. */
function keepLiveAddress(row: Row, locale: string, slug: string) {
  if (row.published !== null && (row.locale !== locale || row.slug !== slug)) {
    throw new AppError("conflict", "This item is live: take it off the site to change its address");
  }
}

/**
 * Creates an item (no `id`) or saves a new draft of one, keeping the draft before as a version. Drafts
 * only: the live copy never changes here, so the AI may call it when the type's `edit` permission allows
 * (ADR 0007). `baseRevision` = the `updatedAt` the caller read: changed since → conflict, nothing saved
 * (ADR 0072). The type's `serverFields` in `input` are ignored; plugin code writes them with `server`,
 * never for the AI (ADR 0080).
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
  const before = id ? await findUsable(deps, type, id) : undefined;
  if (before) assertBaseRevision(before.updatedAt, baseRevision, readAgain("item"));
  else await assertMayAddContent(deps);
  const draft = await draftToSave(type, data, before?.draft, server);
  const action = before ? "save_draft" : "create";
  return writeDraft(deps, actor, type, before, { locale, slug, draft }, { action });
}

type Next = { locale: string; slug: string; draft: Data };

/**
 * The statements that keep the draft a save replaces as an older version (ADR 0079). None when the save
 * changes nothing, server-only fields included: a sync that saves the same data again must not push out
 * the real versions.
 */
function keepVersion(deps: SecretFreeDeps, actor: Actor, before: Row, next: Next, createdAt: string) {
  const { locale, slug, draft } = before;
  if (locale === next.locale && slug === next.slug && sameJson(draft, next.draft)) return [];
  const viaAi = actor.type === "ai";
  const version = { id: deps.ids.newId(), authorId: actor.userId, viaAi, createdAt };
  return revisionStatements(deps.db, "item", toItem(before), version);
}

/** Writes a checked draft, new or over the version `before`: the save of a draft and of an older version. */
export async function writeDraft(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  before: Row | undefined,
  next: Next,
  audit: { action: string; meta?: Data },
): Promise<Item> {
  const { locale, slug, draft } = next;
  const now = deps.clock.now();
  const by = actor.userId;
  const id = before?.id ?? deps.ids.newId();
  if (before) keepLiveAddress(before, locale, slug);
  const photos = newRefs(mediaRefs(draft, "data"), mediaRefs(before?.draft, "data"));
  await assertMediaExist(deps.db, actor, photos);
  await assertSlugFree(deps, type, locale, slug, id);
  const set = { locale, slug, draft, updatedBy: by, updatedAt: now };
  const made = { id, type: type.id, published: null, publishedAt: null };
  if (before) await updateSeen(deps, before, set, keepVersion(deps, actor, before, next, now));
  else await deps.db.insert(items).values({ ...made, ...set, createdBy: by, createdAt: now });
  await changed(deps, actor, type, id, audit.action, audit.meta);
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

/** Up to `ITEMS_BY_ID_MAX` items by id in one query, in the order asked; the trash is left out (ADR 0088). */
export async function getItems(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  ids: readonly string[],
): Promise<Item[]> {
  requirePermission(actor, type.edit);
  const wanted = [...new Set(ids)];
  if (wanted.length > ITEMS_BY_ID_MAX)
    throw new AppError("validation", `At most ${ITEMS_BY_ID_MAX} ids at once`);
  if (wanted.length === 0) return [];
  const rows = await deps.db
    .select()
    .from(items)
    .where(and(eq(items.type, type.id), inArray(items.id, wanted), isNull(items.trashedAt)));
  const byId = new Map(rows.map((row) => [row.id, row]));
  return wanted.flatMap((id) => (byId.has(id) ? [toItem(byId.get(id) as Row)] : []));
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
