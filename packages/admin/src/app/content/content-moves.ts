import type { ContentStatus } from "@pagewell/schemas";
import { mayPublish } from "../core/roles";
import type { ContentMove } from "./content.api";

export type Move = ContentMove & { label: string; done: string };

const SEND: Move = { to: "in_review", label: "Send for approval", done: "Sent for approval." };
const PUBLISH: Move = { to: "published", label: "Publish", done: "It is live." };
const TO_DRAFT: Move = { to: "draft", label: "Back to draft", done: "It is a draft again." };
const OFFLINE: Move = { to: "draft", label: "Take offline", done: "It is offline. It is a draft again." };

/** The buttons for the next state of a post or page. Hides only what the server would refuse. */
export function movesFor(status: ContentStatus, role: string | undefined): Move[] {
  if (!mayPublish(role)) return status === "draft" ? [SEND] : status === "in_review" ? [TO_DRAFT] : [];
  if (status === "published") return [OFFLINE];
  return status === "draft" ? [SEND, PUBLISH] : [TO_DRAFT, PUBLISH];
}

/**
 * Whether to offer a publish time and the trash: to publishers, for what is not live or scheduled.
 * (That goes back to draft first.)
 */
export const mayScheduleOrTrash = (status: ContentStatus, role: string | undefined): boolean =>
  mayPublish(role) && (status === "draft" || status === "in_review");

/** Puts a post live by itself at `publishAt` (UTC). */
export const scheduleAt = (publishAt: string): Move => ({
  to: "scheduled",
  publishAt,
  label: "Publish later",
  done: "The post goes live by itself at that time.",
});
