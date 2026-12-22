import type { ContentStatus, Post } from "@pagewell/schemas";
import { mayPublish } from "../core/roles";

export type Move = { to: ContentStatus; label: string; done: string };

const SEND: Move = { to: "in_review", label: "Send for approval", done: "Sent for approval." };
const PUBLISH: Move = { to: "published", label: "Publish", done: "The post is live." };
const TO_DRAFT: Move = { to: "draft", label: "Back to draft", done: "The post is a draft again." };
const OFFLINE: Move = {
  to: "draft",
  label: "Take offline",
  done: "The post is offline. It is a draft again.",
};

/** The buttons for a post's next state. Hides only what the server would refuse. */
export function movesFor(status: ContentStatus, role: string | undefined): Move[] {
  if (!mayPublish(role)) return status === "draft" ? [SEND] : status === "in_review" ? [TO_DRAFT] : [];
  if (status === "published") return [OFFLINE];
  return status === "draft" ? [SEND, PUBLISH] : [TO_DRAFT, PUBLISH];
}

type Person = { userId: string; role: string } | null;

/** Who may change a post: publishers any post; an author only an own one that is not live or scheduled. */
export function mayChange(post: Pick<Post, "status" | "authorId"> | null, person: Person): boolean {
  if (!post || mayPublish(person?.role)) return true;
  return post.authorId === person?.userId && (post.status === "draft" || post.status === "in_review");
}
