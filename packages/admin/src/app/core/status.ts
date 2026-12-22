import type { ContentStatus } from "@pagewell/schemas";

/** The state of a post or page in the owner's words. */
export const STATUS_LABEL: Readonly<Record<ContentStatus, string>> = {
  draft: "Draft",
  in_review: "Waiting for approval",
  scheduled: "Scheduled",
  published: "Live",
};
