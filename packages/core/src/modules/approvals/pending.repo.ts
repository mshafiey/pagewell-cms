import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { pages, posts } from "../../db/schema/index.js";

/**
 * Ids of the posts and pages that wait for a person (`in_review`) or came back with a reason (a draft
 * whose last review note is `sent_back`), newest change first. One query per kind.
 */
export async function listPendingIds(db: Db, limit: number) {
  const ids = (table: typeof posts | typeof pages, extra?: ReturnType<typeof eq>) => {
    const sentBack = and(
      eq(table.status, "draft"),
      sql`json_extract(${table.reviewNote}, '$.kind') = 'sent_back'`,
    );
    return db
      .select({ id: table.id })
      .from(table)
      .where(and(isNull(table.trashedAt), extra, or(eq(table.status, "in_review"), sentBack)))
      .orderBy(desc(table.updatedAt), desc(table.id))
      .limit(limit);
  };
  const [postRows, pageRows] = await Promise.all([ids(posts, eq(posts.type, "post")), ids(pages)]);
  return { posts: postRows.map((r) => r.id), pages: pageRows.map((r) => r.id) };
}
