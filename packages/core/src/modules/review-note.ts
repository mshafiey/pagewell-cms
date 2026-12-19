import type { ContentStatus, ReviewNote } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import { AppError } from "../errors.js";

/**
 * The review note a status change leaves. To review: the sender's note. Back to draft from review:
 * the reason it was sent back. Any other change (or none given) clears it, so an old note never
 * sticks to live content. `makeHome`: a page sent for review asks to become the home page.
 */
export function nextReviewNote(
  actor: Actor,
  from: ContentStatus,
  to: ContentStatus,
  note: string | undefined,
  now: string,
  makeHome?: boolean,
): ReviewNote | null {
  if (makeHome && !(note && to === "in_review")) {
    throw new AppError("validation", "The home page ask goes with sending a page for review, with a note", {
      makeHome: ["Only when sending a page for review with a note"],
    });
  }
  if (!note) return null;
  if (to !== "in_review" && !(to === "draft" && from === "in_review")) {
    throw new AppError("validation", "A note goes only with review or sending back", {
      note: ["Only when sending for review, or back from review"],
    });
  }
  const kind = to === "in_review" ? "submitted" : "sent_back";
  const extra = { ...(makeHome && { makeHome: true }), ...(actor.type === "ai" && { byAi: true }) };
  return { kind, text: note, by: actor.userId, at: now, ...extra };
}
