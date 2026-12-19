import type { PublicPostsQuery } from "@pagewell/schemas";
import { and, desc, eq, lt, or } from "drizzle-orm";
import { posts, postTranslations, redirects } from "../../db/schema/index.js";
import { livePost, postIn, type ReadDeps } from "./live.rules.js";

export type PublicPost = { slug: string; title: string; summary: string | null; publishedAt: string };
export type PublicPostPage = { items: PublicPost[]; nextCursor: string | null };

/**
 * The public post list: a few fields, newest first, one query. The cursor is
 * `<publishedAt>|<id>` (checked by `PublicPostsQuerySchema`); `nextCursor` is null on the last page.
 */
export async function listPublicPosts(deps: ReadDeps, query: PublicPostsQuery): Promise<PublicPostPage> {
  const [at, id] = query.cursor?.split("|") ?? [];
  const after =
    at && id ? or(lt(posts.publishedAt, at), and(eq(posts.publishedAt, at), lt(posts.id, id))) : undefined;
  const rows = (await deps.db
    .select({
      id: posts.id,
      slug: postTranslations.slug,
      title: postTranslations.title,
      summary: postTranslations.summary,
      publishedAt: posts.publishedAt,
    })
    .from(posts)
    .innerJoin(postTranslations, postIn(query.locale))
    .where(and(livePost, after))
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(query.limit + 1)) as (PublicPost & { id: string })[];
  const items = rows.slice(0, query.limit).map(({ id: _id, ...post }) => post);
  const last = rows[query.limit - 1];
  return { items, nextCursor: rows.length > query.limit && last ? `${last.publishedAt}|${last.id}` : null };
}

/** The stored redirect for an exact path, or null. One query. */
export async function lookupRedirect(deps: ReadDeps, path: string) {
  const [row] = await deps.db
    .select({ to: redirects.toPath, status: redirects.status })
    .from(redirects)
    .where(eq(redirects.fromPath, path));
  return row ?? null;
}
