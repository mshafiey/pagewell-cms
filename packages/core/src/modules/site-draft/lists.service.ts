import type { ListSummary } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { listHeads, listUses } from "./lists.repo.js";
import { requireEditor } from "./site-draft.service.js";

/** All lists as the site preview shows them, each with the pages it is on. One list: `getSitePart("list:<id>")`. */
export async function getSiteLists(deps: Deps, actor: Actor): Promise<ListSummary[]> {
  requireEditor(actor);
  const [heads, uses] = await Promise.all([listHeads(deps.db), listUses(deps.db)]);
  return heads.map((head) => ({
    ...head,
    usedOn: uses
      .filter((u) => u.list === head.id)
      .map(({ page, title, draft }) => ({ page, title, ...(draft === 1 && { draft: true as const }) })),
  }));
}
