import type { McpReviewItem, Page, Post } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { aiDraftsOnly, can } from "../../permissions/permissions.js";
import { insertAuditRowsStatements } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { closeNotesFor } from "../business/ai-notes.service.js";
import { loadPages, draftsToReview as pagesToReview } from "../pages/pages.repo.js";
import { loadPosts, draftsToReview as postsToReview } from "../posts/posts.repo.js";
import { canEditPost } from "../posts/posts.service.js";
import { nextReviewNote } from "../review-note.js";

export type SubmitResult = McpReviewItem & ({ status: "in_review"; updatedAt: string } | { error: string });

type Kind = McpReviewItem["type"];

const NO_RIGHT = "You do not have permission to do this";

/** Why this item cannot go to review, in the words of the one-item path; null when it can. */
function refusal(actor: Actor, kind: Kind, item: Post | Page | undefined): string | null {
  // The order of the one-item path: a page needs the right first, a post needs the post (own posts).
  if (kind === "page" && !can(actor, "pages:edit")) return NO_RIGHT;
  if (!item) return `No ${kind} with this id`;
  if (kind === "post" && !canEditPost(actor, item as Post)) return NO_RIGHT;
  if (item.trashedAt) return `This ${kind} is in the trash, restore it first`;
  if (item.status === "in_review") return "It is already waiting for review";
  if (item.status === "draft") return null;
  return actor.type === "ai"
    ? aiDraftsOnly({ kind, status: item.status })
    : `A ${kind} cannot go from ${item.status} to in_review`;
}

const idsOf = (list: McpReviewItem[], kind: Kind) => list.filter((i) => i.type === kind).map((i) => i.id);

async function auditMoved(deps: Deps, actor: Actor, moved: McpReviewItem[]) {
  const meta = { from: "draft", to: "in_review", note: true };
  const rows = moved.map((i) =>
    auditRow(deps, actor, { action: `${i.type}.transition`, targetType: i.type, targetId: i.id, meta }),
  );
  for (const insert of insertAuditRowsStatements(deps.db, rows)) await insert;
}

/**
 * Several drafts go to review with one note, in a fixed number of queries for any list, so a
 * full list stays inside a small per-request budget. Each item succeeds or fails alone. No
 * `content:afterChange`: a draft waiting for review is as unpublished as before.
 */
export async function submitManyForReview(
  deps: Deps,
  actor: Actor,
  items: McpReviewItem[],
  note: string,
): Promise<SubmitResult[]> {
  const [posts, pages] = await Promise.all([
    loadPosts(deps.db, idsOf(items, "post")),
    loadPages(deps.db, idsOf(items, "page")),
  ]);
  const find = (i: McpReviewItem) => (i.type === "post" ? posts : pages).find((x) => x.id === i.id);
  const now = deps.clock.now();
  const reviewNote = nextReviewNote(actor, "draft", "in_review", note, now);
  const errors = new Map(items.map((i) => [i, refusal(actor, i.type, find(i))]));
  const sent = items.filter((i) => !errors.get(i));
  const move = (kind: Kind, run: typeof postsToReview) => {
    const ids = idsOf(sent, kind);
    return ids.length ? run(deps.db, ids, now, reviewNote) : [];
  };
  const [movedPosts, movedPages] = await Promise.all([
    move("post", postsToReview),
    move("page", pagesToReview),
  ]);
  // Sent again, so the notes the owner sent them back with are done.
  await closeNotesFor(deps, actor, "post", movedPosts);
  await closeNotesFor(deps, actor, "page", movedPages);
  const isMoved = (i: McpReviewItem) => (i.type === "post" ? movedPosts : movedPages).includes(i.id);
  await auditMoved(deps, actor, sent.filter(isMoved));
  return items.map((i) => {
    const error =
      errors.get(i) ?? (isMoved(i) ? null : `This ${i.type} was changed meanwhile, read it again`);
    return error ? { ...i, error } : { ...i, status: "in_review", updatedAt: now };
  });
}
