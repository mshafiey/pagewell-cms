import type { Post } from "@pagewell/schemas";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { batchGuardWith, runGuarded } from "../../db/db.js";
import { postPluginFields, posts } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { parseOrThrow } from "../../plugins/parse.js";
import {
  allPluginPostFields,
  type PluginPostFieldsEntry,
  pluginPostFields,
} from "../../plugins/post-fields.js";
import { isPluginOn } from "../../plugins/state.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertBaseRevision, readAgain } from "../revision-check.js";
import { getSettings } from "../settings/settings.service.js";
import { emitSiteChanged } from "../site-changed.js";
import { changedMeanwhile } from "./posts.save.js";
import { getPost, getWritablePost } from "./posts.service.js";

// Plugin fields on core posts: one row per post and plugin, checked by the plugin's schema. Only
// plugins that are on are read or saved; the AI reads them and never saves them. Per-locale fields
// (ADR 0059) store `{ <locale>: value }`, one entry per translation of the post.

/** Plugin id → that plugin's fields of one post. */
export type PostPluginFields = Record<string, Record<string, unknown>>;

/** The plugins that are on and declare post fields. Cached settings: no query on a hit. */
async function fieldsOn(deps: Deps) {
  const { plugins } = (await getSettings(deps)).settings;
  return allPluginPostFields().filter((e) => isPluginOn(plugins, e.pluginId));
}

/** The plugin fields of a post the caller already read. One query, none without such plugins. */
export async function pluginFieldsOf(deps: Deps, postId: string): Promise<PostPluginFields> {
  const ids = (await fieldsOn(deps)).map((e) => e.pluginId);
  if (ids.length === 0) return {};
  const rows = await deps.db
    .select({ pluginId: postPluginFields.pluginId, data: postPluginFields.data })
    .from(postPluginFields)
    .where(and(eq(postPluginFields.postId, postId), inArray(postPluginFields.pluginId, ids)));
  return Object.fromEntries(rows.map((r) => [r.pluginId, r.data]));
}

/** The same for the AI: each plugin's label and one-line description with its data. */
export async function describedPluginFieldsOf(deps: Deps, postId: string) {
  const data = await pluginFieldsOf(deps, postId);
  const on = await fieldsOn(deps);
  return Object.fromEntries(
    on.map((e) => [
      e.pluginId,
      {
        label: e.label,
        about: e.description,
        ...(e.perLocale && { perLocale: true }),
        data: data[e.pluginId] ?? null,
      },
    ]),
  );
}

/** The plugin fields of one post, for anyone who may read posts. */
export async function readPostPluginFields(deps: Deps, actor: Actor, postId: string) {
  await getPost(deps, actor, postId);
  return pluginFieldsOf(deps, postId);
}

/**
 * The value to store: the body checked by the plugin's schema, or for per-locale fields each entry,
 * keyed by a language the post has a translation in.
 */
function checkedFields(
  entry: PluginPostFieldsEntry,
  body: unknown,
  locales: readonly string[],
): Record<string, unknown> {
  const message = `Invalid ${entry.label}`;
  if (!entry.perLocale) return parseOrThrow(entry.schema, body, message) as Record<string, unknown>;
  if (!body || typeof body !== "object") throw new AppError("validation", message);
  const out: Record<string, unknown> = {};
  for (const [locale, value] of Object.entries(body)) {
    if (!locales.includes(locale)) {
      throw new AppError("validation", message, { [locale]: ["Not a language of this post"] });
    }
    out[locale] = parseOrThrow(entry.schema, value, message, locale);
  }
  return out;
}

/** True while the post is not trashed and still is the version the service read. */
const stillAs = (seen: Post) =>
  sql`EXISTS (SELECT 1 FROM ${posts} WHERE ${posts.id} = ${seen.id} AND ${posts.type} = 'post'
    AND ${posts.status} = ${seen.status} AND ${posts.updatedAt} = ${seen.updatedAt}
    AND ${posts.trashedAt} IS NULL)`;

/**
 * Saves one plugin's fields of a post, replacing them. People only; the same rights as changing the
 * post (a live post needs publish rights). The plugin's schema checks the body (per-locale fields:
 * each translation's entry). The save is a new version of the post, so whoever has it open for approval
 * must look again (ADR 0072). A post changed, moved or trashed meanwhile is a conflict: nothing is written.
 * `baseRevision` = the post's `updatedAt` the caller read, as in `updatePost`; the answer has the new one.
 */
export async function savePostPluginFields(
  deps: Deps,
  actor: Actor,
  postId: string,
  pluginId: string,
  body: unknown,
  baseRevision?: string,
): Promise<{ data: Record<string, unknown>; updatedAt: string }> {
  if (actor.type === "ai") throw new AppError("forbidden", "Only a person changes these fields");
  const entry = pluginPostFields(pluginId);
  if (!entry || !(await fieldsOn(deps)).includes(entry)) throw new AppError("not_found", "Not found");
  const seen = await getWritablePost(deps, actor, postId);
  assertBaseRevision(seen.updatedAt, baseRevision, readAgain("post"));
  const data = checkedFields(
    entry,
    body,
    seen.translations.map((t) => t.locale),
  );
  const updatedAt = deps.clock.now();
  // The rights and languages above were checked against `seen`: write only if the post still is that version.
  const ok = await runGuarded(deps.db, [
    batchGuardWith(deps.db, stillAs(seen)),
    deps.db
      .insert(postPluginFields)
      .values({ postId, pluginId, data, updatedAt })
      .onConflictDoUpdate({
        target: [postPluginFields.postId, postPluginFields.pluginId],
        set: { data, updatedAt },
      }),
    deps.db.update(posts).set({ updatedAt }).where(eq(posts.id, postId)),
  ]);
  if (!ok) throw changedMeanwhile();
  await recordAudit(deps, actor, { action: "post.update", targetType: "post", targetId: postId });
  // A live post shows these fields on its page (ADR 0056): cached pages must be drawn again.
  if (seen.status === "published") await emitSiteChanged(deps, "content", actor);
  return { data, updatedAt };
}
