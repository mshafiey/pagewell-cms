import { MEDIA_USAGE_NAMES, type MediaUsage, type MediaUses } from "@pagewell/schemas";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import {
  lists,
  pages,
  pageTranslations,
  posts,
  postTranslations,
  settings,
  siteDraft,
} from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import { getMedia } from "./media.service.js";

/** Ids are stored as JSON strings, so `"<id>"` is searched in the JSON text of a column. */
const idIn = (id: string) => (column: unknown) => sql<boolean>`instr(${column}, ${`"${id}"`}) > 0`;

/**
 * Where a photo is used, so the delete confirm can name it: posts (cover or body), pages (sections)
 * lists and the brand's logo. Not in the trash. Four queries; ids are stored as JSON strings, so `"<id>"`
 * is searched in the JSON text.
 */
export async function getMediaUsage(deps: Deps, actor: Actor, id: string): Promise<MediaUsage> {
  requirePermission(actor, "media:read");
  await getMedia(deps, actor, id);
  const has = idIn(id);
  const limit = MEDIA_USAGE_NAMES + 1;
  const [postRows, pageRows, listRows, brandRows] = await Promise.all([
    deps.db
      .select({ id: posts.id, title: sql<string>`min(${postTranslations.title})` })
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .where(and(isNull(posts.trashedAt), or(eq(posts.coverMediaId, id), has(postTranslations.body))))
      .groupBy(posts.id)
      .limit(limit),
    deps.db
      .select({ id: pages.id, title: sql<string>`min(${pageTranslations.title})` })
      .from(pages)
      .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
      .where(and(isNull(pages.trashedAt), has(pageTranslations.blocks)))
      .groupBy(pages.id)
      .limit(limit),
    deps.db
      .select({
        id: lists.id,
        title: sql<string>`(SELECT min(t.value->>'name') FROM json_each(${lists.data}, '$.texts') t)`,
      })
      .from(lists)
      .where(has(lists.data))
      .limit(limit),
    deps.db
      .select({ key: settings.key })
      .from(settings)
      .where(and(eq(settings.key, "brand"), has(settings.value))),
  ]);
  return { posts: postRows, pages: pageRows, lists: listRows, look: brandRows.length > 0 };
}

/** The photo a row of `json_each` names, and whether a JSON text holds it. */
const photo = sql<string>`photo.value`;
const holds = (column: unknown) => sql<boolean>`instr(${column}, '"' || photo.value || '"') > 0`;
const FRONT = "Front page";

/**
 * Where each of these photos is used, for the photo picker. Five queries for all of them, whatever their
 * number. The test preview counts too: a photo just chosen there is not "not used yet".
 */
export async function getMediaUses(deps: Deps, actor: Actor, ids: string[]): Promise<MediaUses> {
  requirePermission(actor, "media:read");
  const photos = sql`json_each(${JSON.stringify(ids)}) photo`;
  const { db } = deps;
  // Admin only, one picker page at a time: each query reads its table once per photo (no index fits instr).
  const rows = await Promise.all([
    db
      .select({ id: photo, name: sql<string>`min(${postTranslations.title})` })
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .innerJoin(photos, or(eq(posts.coverMediaId, photo), holds(postTranslations.body)))
      .where(isNull(posts.trashedAt))
      .groupBy(posts.id, photo),
    db
      .select({ id: photo, name: sql<string>`min(${pageTranslations.title})` })
      .from(pages)
      .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
      .innerJoin(photos, holds(pageTranslations.blocks))
      .where(isNull(pages.trashedAt))
      .groupBy(pages.id, photo),
    db
      .select({ id: photo, name: sql<string>`${lists.data}->>'$.texts[0].name'` })
      .from(lists)
      .innerJoin(photos, holds(lists.data)),
    db
      .select({ id: photo, name: sql<string>`${FRONT}` })
      .from(settings)
      .innerJoin(photos, and(eq(settings.key, "brand"), holds(settings.value))),
    // The test preview is seen only by those who may change pages.
    !can(actor, "pages:edit")
      ? []
      : db
          .select({
            id: photo,
            name: sql<string>`coalesce(${siteDraft.data}->>'$.translations[0].title', ${siteDraft.data}->>'$.texts[0].name', ${FRONT})`,
          })
          .from(siteDraft)
          .innerJoin(photos, holds(siteDraft.data)),
  ]);
  const uses: MediaUses = {};
  for (const { id, name } of rows.flat()) {
    const names = uses[id] ?? [];
    if (!names.includes(name) && names.length < MEDIA_USAGE_NAMES) uses[id] = [...names, name];
  }
  return uses;
}

const LIVE = ["published", "scheduled"] as const;

/**
 * True when a published or scheduled post or page, or the published home design or a list, shows the photo.
 * The site logo is in the settings: the caller checks it.
 */
export async function isMediaLive(db: Deps["db"], id: string): Promise<boolean> {
  const has = idIn(id);
  const one = { one: sql`1` };
  const [inPosts, inPages, inBrand, inLists] = await Promise.all([
    db
      .select(one)
      .from(posts)
      .innerJoin(postTranslations, eq(postTranslations.postId, posts.id))
      .where(and(inArray(posts.status, LIVE), or(eq(posts.coverMediaId, id), has(postTranslations.body))))
      .limit(1),
    db
      .select(one)
      .from(pages)
      .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
      .where(and(inArray(pages.status, LIVE), has(pageTranslations.blocks)))
      .limit(1),
    db
      .select(one)
      .from(settings)
      .where(and(eq(settings.key, "brand"), has(settings.value))),
    db.select(one).from(lists).where(has(lists.data)).limit(1),
  ]);
  return inPosts.length + inPages.length + inBrand.length + inLists.length > 0;
}
