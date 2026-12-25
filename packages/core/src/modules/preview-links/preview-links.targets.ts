import type { PreviewTargetKind } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { items } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { can } from "../../permissions/permissions.js";
import type { PluginRegistry } from "../../plugins/installed.js";
import { itemPages } from "../../plugins/item-pages.js";
import { isPluginOn } from "../../plugins/state.js";
import { itemLocaleFor } from "../items/items.pages.js";
import { same } from "../items/items.rows.js";
import { findPage } from "../pages/pages.repo.js";
import { findPost } from "../posts/posts.repo.js";
import { canEditPost } from "../posts/posts.service.js";
import { getSettings } from "../settings/settings.service.js";
import { PREVIEWABLE } from "./preview-links.end.js";

// What a guest link can point at (ADR 0041), in the one shape the service checks: a draft post, a draft
// page, or a draft plugin item of a content type with a public page (ADR 0042).

export type ShareTarget = {
  id: string;
  /** The row's state as read: the link is written only while the row still has it. */
  status: string;
  updatedAt: string;
  /** Not live, not scheduled, not in the trash; an item also while its draft differs from its live copy. */
  draft: boolean;
  /** Visitors see an older version of it, so a guest is asked nothing about the change (ADR 0061). */
  live?: boolean;
  /** The languages a link may show it in. */
  locales: readonly string[];
  /** Why no link can be made for it now. */
  refused?: string;
};

/** The target, when it exists, and whether this person may edit it (asked even when it does not exist). */
export type FoundTarget = { target?: ShareTarget; mayEdit: boolean };

async function findPostTarget(deps: Deps, actor: Actor, id: string): Promise<FoundTarget> {
  const post = await findPost(deps.db, id);
  return {
    target: post && contentTarget(post),
    mayEdit: post ? canEditPost(actor, post) : can(actor, "posts:edit"),
  };
}

async function findPageTarget(deps: Deps, actor: Actor, id: string): Promise<FoundTarget> {
  const page = await findPage(deps.db, id);
  return { target: page && contentTarget(page), mayEdit: can(actor, "pages:edit") };
}

type Content = { id: string; status: string; updatedAt: string; trashedAt: string | null };
const contentTarget = (row: Content & { translations: { locale: string }[] }): ShareTarget => ({
  id: row.id,
  status: row.status,
  updatedAt: row.updatedAt,
  draft: PREVIEWABLE.has(row.status) && !row.trashedAt,
  locales: row.translations.map((t) => t.locale),
});

/** An item of a type some installed plugin registered; edit rights are the type's own. */
async function findItemTarget(deps: Deps, actor: Actor, id: string, plugins: PluginRegistry) {
  const [row] = await deps.db
    .select({
      type: items.type,
      locale: items.locale,
      draft: items.draft,
      published: items.published,
      updatedAt: items.updatedAt,
      trashedAt: items.trashedAt,
    })
    .from(items)
    .where(eq(items.id, id))
    .limit(1);
  const type = row && plugins.flatMap((p) => p.contentTypes).find((t) => t.id === row.type);
  if (!row || !type) return { mayEdit: false };
  const entry = itemPages(plugins).find((e) => e.type.id === row.type);
  const { settings } = await getSettings(deps);
  const target: ShareTarget = {
    id,
    status: "draft",
    updatedAt: row.updatedAt,
    draft: !row.trashedAt && (row.published === null || !same(row.draft, row.published)),
    live: row.published !== null,
    // An item of every language (`itemLocale: "main"`) can be shown in each language of the site.
    locales: entry ? settings.locales.filter((l) => itemLocaleFor(settings, entry, l) === row.locale) : [],
    ...(!entry && { refused: "Items of this kind have no public page, so they cannot be shared." }),
    ...(entry &&
      !isPluginOn(settings.plugins, entry.pluginId) && { refused: "Turn the app on to share its items." }),
  };
  return { target, mayEdit: can(actor, type.edit) };
}

export function findShareTarget(
  deps: Deps,
  actor: Actor,
  kind: PreviewTargetKind,
  id: string,
  plugins: PluginRegistry,
): Promise<FoundTarget> {
  if (kind === "item") return findItemTarget(deps, actor, id, plugins);
  return kind === "post" ? findPostTarget(deps, actor, id) : findPageTarget(deps, actor, id);
}
