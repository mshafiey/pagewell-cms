import { LISTS_MAX, SITE_DRAFT_PARTS_MAX, SITE_PART_SIZE_MAX, type SiteChange } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { Checked, Edited } from "./check.js";
import type { DraftRow } from "./draft.repo.js";
import { listKeys } from "./lists.repo.js";
import type { LoadedPart } from "./parts.js";

// The rules every change of the site preview passes before it is saved (ADR 0021).

export const partChanged = (keys: string[], message = "This part changed, look again") =>
  new AppError("conflict", message, Object.fromEntries(keys.map((k) => [k, ["Changed meanwhile"]])));

/** Changes that make new content: refused while the content guard says no. */
export const MAKES_CONTENT = new Set<string>(["add_page", "add_list", "copy_list"]);

/** A website holds `LISTS_MAX` lists, counted as the preview shows them after these changes. */
export async function assertListRoom(deps: Deps, changes: SiteChange[], edited: Edited[]) {
  if (!changes.some((c) => c.op === "add_list" || c.op === "copy_list")) return;
  const present = new Set(await listKeys(deps.db));
  for (const { before, data } of edited) {
    if (data === null) present.delete(before.key);
    else if (before.key.startsWith("list:")) present.add(before.key);
  }
  if (present.size <= LISTS_MAX) return;
  throw new AppError("conflict", `A website can have ${LISTS_MAX} lists. Delete one you do not need first`);
}

/**
 * What the caller looked at: the `rev` of each part. `onlyChanged` (the AI): a part the preview has not
 * changed may be left out (the live one is the base); a part it changed, or one that is sent, must match.
 */
export type Seen = { revs: Record<string, string>; onlyChanged?: boolean; message?: string };

/** Nobody overwrites a change they did not see: each part must still have the `rev` the caller looked at. */
export function assertSeen(parts: LoadedPart[], { revs, onlyChanged, message }: Seen) {
  const checked = onlyChanged ? parts.filter((p) => p.inDraft || p.key in revs) : parts;
  const changed = checked.filter((p) => p.rev !== (revs[p.key] ?? "")).map((p) => p.key);
  if (changed.length > 0) throw partChanged(changed, message);
}

// The preview stays small: it shares the database's storage with the live site.
export function assertRoom(heads: unknown[], before: LoadedPart[]) {
  if (heads.length + before.filter((b) => !b.inDraft).length <= SITE_DRAFT_PARTS_MAX) return;
  throw new AppError("conflict", "The site preview is full. Apply or throw away some changes first");
}
export function assertSize(rows: DraftRow[]) {
  const big = rows.find((r) => (r.data?.length ?? 0) + (r.search?.length ?? 0) > SITE_PART_SIZE_MAX);
  if (big) throw new AppError("validation", "This part is too large", { [big.key]: ["Too large"] });
}

/** A page, menu or list that was never live and is removed again just leaves the preview. */
export const toRows = (before: LoadedPart[], checked: Checked[]): DraftRow[] =>
  before.flatMap(({ key, liveAt }, i) => {
    const { data = null, search = null } = checked[i] ?? {};
    if (data === null && liveAt === "") return [];
    return [{ key, liveAt, search, data: data === null ? null : JSON.stringify(data) }];
  });
