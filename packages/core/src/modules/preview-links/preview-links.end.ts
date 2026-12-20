import type { PreviewTargetKind } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { deleteLinksOf } from "./preview-links.repo.js";

/** The states a shared draft may be in. Scheduled counts as live: its links end when it is scheduled. */
export const PREVIEWABLE: ReadonlySet<string> = new Set(["draft", "in_review"]);

/** A draft that is scheduled or goes live is no longer a draft: its guest links end for good. */
export async function endPreviewLinks(
  deps: Pick<Deps, "db">,
  target: { type: PreviewTargetKind; id: string },
  to: string,
): Promise<void> {
  if (PREVIEWABLE.has(to)) return;
  await deleteLinksOf(deps.db, target.type, target.id);
}
