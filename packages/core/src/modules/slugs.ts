import type { Locale } from "@pagewell/schemas";
import { and, eq, ne, or } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Db } from "../db/db.js";
import { pages, pageTranslations, posts, postTranslations } from "../db/schema/index.js";
import { AppError } from "../errors.js";

// Pages and posts share one URL space, `/{locale}/{slug}`. Slugs of trashed items stay taken,
// so restoring an item never breaks a link.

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

/** Throws `conflict` when another page or post already uses one of the slugs. */
export async function assertSlugsFree(
  db: Db,
  slugs: readonly LocaleSlug[],
  except?: { type: Kind; id: string },
): Promise<void> {
  if (slugs.length === 0) return;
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
