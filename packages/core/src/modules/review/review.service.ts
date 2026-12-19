import type { McpReviewItem, McpSubmitForReviewInput } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requireLiveRight } from "../../permissions/permissions.js";
import { getPage, transitionPage } from "../pages/pages.service.js";
import { getPost, transitionPost } from "../posts/posts.service.js";

const loadItem = (deps: Deps, actor: Actor, item: McpReviewItem) =>
  item.type === "post" ? getPost(deps, actor, item.id) : getPage(deps, actor, item.id);

/**
 * The AI asks a person to look at a draft: status `in_review` with its note (for example
 * "publish it and make it the home page"). Only drafts; the person publishes or sends it back.
 */
export async function submitForReview(deps: Deps, actor: Actor, input: McpSubmitForReviewInput) {
  const item = await loadItem(deps, actor, input);
  if (item.status === "in_review") throw new AppError("conflict", "It is already waiting for review");
  if (item.status !== "draft") {
    const right = input.type === "post" ? "posts:publish" : "pages:publish";
    requireLiveRight(actor, right, { kind: input.type, status: item.status });
  }
  const change = { to: "in_review" as const, note: input.note, makeHome: input.makeHome };
  return input.type === "post"
    ? transitionPost(deps, actor, input.id, change)
    : transitionPage(deps, actor, input.id, change);
}

/**
 * The AI takes back what it sent: in review → draft, the note is cleared. Only an item this
 * account sent with a note (the AI's submit always has one), never one a person put in review.
 */
export async function withdrawSubmission(deps: Deps, actor: Actor, input: McpReviewItem) {
  const item = await loadItem(deps, actor, input);
  if (item.status !== "in_review") {
    throw new AppError("conflict", `This ${input.type} is not waiting for review (it is ${item.status})`);
  }
  const note = item.reviewNote;
  if (note?.kind !== "submitted" || note.by !== actor.userId) {
    throw new AppError("forbidden", "You can only withdraw what you sent for review yourself");
  }
  const change = { to: "draft" as const };
  return input.type === "post"
    ? transitionPost(deps, actor, input.id, change)
    : transitionPage(deps, actor, input.id, change);
}
