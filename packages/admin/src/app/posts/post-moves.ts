import type { Post } from "@pagewell/schemas";
import { mayPublish } from "../core/roles";

type Person = { userId: string; role: string } | null;

/** Who may change a post: publishers any post; an author only an own one that is not live or scheduled. */
export function mayChange(post: Pick<Post, "status" | "authorId"> | null, person: Person): boolean {
  if (!post || mayPublish(person?.role)) return true;
  return post.authorId === person?.userId && (post.status === "draft" || post.status === "in_review");
}

/** What visitors notice when an older version of a post in this state comes back. */
export const VERSION_WARNING: Partial<Record<Post["status"], string>> = {
  published: "Visitors see it at once.",
  scheduled: "It goes live at the set time.",
};
