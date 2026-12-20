import type { Locale } from "@pagewell/schemas";
import { and, eq, ne, or } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Db } from "../db/db.js";
import { pages, pageTranslations, posts, postTranslations } from "../db/schema/index.js";
import { AppError } from "../errors.js";

// Pages and posts share one URL space, `/{locale}/{slug}`. Slugs of trashed items stay taken,
// so restoring an item never breaks a link. Plugin content types take a first address word too
// (`/{locale}/{base}/`, ADR 0042): while the plugin is on, its list wins over a page of that slug.

type Kind = "page" | "post";
export type LocaleSlug = { locale: Locale; slug: string };
type SlugUser = { type: Kind; id: string; title: string; slug: string; trashed: boolean };

const matchesAny = (slugs: readonly LocaleSlug[], locale: AnySQLiteColumn, slug: AnySQLiteColumn) =>
  or(...slugs.map((s) => and(eq(locale, s.locale), eq(slug, s.slug))));

/** The other page or post that uses one of these pairs. `except`: the item being saved. Two queries. */
async function findSlugUser(
  db: Db,
  slugs: readonly LocaleSlug[],
  except?: { type: Kind; id: string },
): Promise<SlugUser | null> {
  const notSelf = (kind: Kind, id: AnySQLiteColumn) =>
    except?.type === kind ? ne(id, except.id) : undefined;
  const [inPages, inPosts] = await Promise.all([
    db
      .select({
        id: pages.id,
        title: pageTranslations.title,
        slug: pageTranslations.slug,
        trashedAt: pages.trashedAt,
      })
      .from(pageTranslations)
      .innerJoin(pages, eq(pages.id, pageTranslations.pageId))
      .where(
        and(matchesAny(slugs, pageTranslations.locale, pageTranslations.slug), notSelf("page", pages.id)),
      )
      .limit(1),
    db
      .select({
        id: posts.id,
        title: postTranslations.title,
        slug: postTranslations.slug,
        trashedAt: posts.trashedAt,
      })
      .from(postTranslations)
      .innerJoin(posts, eq(posts.id, postTranslations.postId))
      .where(
        and(matchesAny(slugs, postTranslations.locale, postTranslations.slug), notSelf("post", posts.id)),
      )
      .limit(1),
  ]);
  const [found, type] = inPages[0] ? [inPages[0], "page" as const] : [inPosts[0], "post" as const];
  if (!found) return null;
  return { type, id: found.id, title: found.title, slug: found.slug, trashed: found.trashedAt !== null };
}

/** The page bases of plugin content types, for the whole process: base → the type's label. */
const pluginBases = new Map<string, string>();

/** Called when plugins are installed: their content types' page bases are no page or post slug. */
export function registerPluginPageBases(list: readonly { base: string; label: string }[]): void {
  for (const { base, label } of list) pluginBases.set(base, label);
}

/** Every plugin page base with its type's label: what the AI is told no page or post may use. */
export const pluginPageBases = () => [...pluginBases].map(([base, label]) => ({ base, label }));

/** The label of the plugin content type whose pages live at `/{locale}/{slug}/`, if any. */
export const pluginPageOf = (slug: string): string | undefined => pluginBases.get(slug);

/** The message a person and the AI see for a slug that is a plugin page base. */
export const pluginBaseMessage = (slug: string, label: string) =>
  `The address "${slug}" belongs to the ${label} pages of an app: while the app is on, its list shows there, not this one. Pick another slug.`;

/**
 * Throws `conflict` when another page or post already uses one of the slugs, or when a slug is a
 * plugin content type's page base. `kept`: the pairs the item already had: a base clash that
 * came with a plugin installed later is not refused again on every save (the AI gets a warning).
 */
export async function assertSlugsFree(
  db: Db,
  slugs: readonly LocaleSlug[],
  except?: { type: Kind; id: string },
  kept: readonly LocaleSlug[] = [],
): Promise<void> {
  if (slugs.length === 0) return;
  const isKept = (s: LocaleSlug) => kept.some((k) => k.locale === s.locale && k.slug === s.slug);
  const clash = slugs.find((s) => pluginBases.has(s.slug) && !isKept(s));
  if (clash) throw new AppError("conflict", pluginBaseMessage(clash.slug, pluginBases.get(clash.slug) ?? ""));
  const user = await findSlugUser(db, slugs, except);
  if (!user) return;
  const hint = user.trashed
    ? " It is in the trash: delete it there or pick another slug."
    : " Pick another slug.";
  throw new AppError(
    "conflict",
    `The ${user.type} "${user.title}" (id ${user.id}) already uses the slug "${user.slug}".${hint}`,
  );
}
