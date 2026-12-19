import {
  CHANGE_KINDS,
  type ChangeKind,
  type MenuItem,
  MenuProposalDataSchema,
  PROPOSAL_DATA,
  type Proposal,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { listMenus } from "../menus/menus.service.js";
import { changeTimes } from "./proposals.repo.js";

// A proposal is "old" when a person changed the thing after the AI proposed its change: it cannot be approved.
// Menus keep no change time, so the proposal holds the list the AI saw (`before`) and it is compared.
// A post or page has `updatedAt`; the proposal holds the one the AI read (`base`).

export const OLD_MENU =
  "The menu was changed after this was proposed, so it cannot be approved. Send it back: the AI proposes it again from the menu as it is now.";
export const OLD_CHANGE =
  "This was changed after the change was proposed, so it cannot be approved. Send it back: the AI reads it again and proposes the change again.";

const sameItems = (a: MenuItem[], b: MenuItem[]) => JSON.stringify(a) === JSON.stringify(b);

/** The menu proposals whose menu is not the one the AI saw any more (changed or deleted by a person). */
async function oldMenus(deps: Deps, actor: Actor, rows: Proposal[]): Promise<string[]> {
  if (!rows.some((p) => p.kind === "menu")) return [];
  const menus = new Map((await listMenus(deps, actor)).map((m) => [m.id, m]));
  return rows.flatMap((p) => {
    const data = MenuProposalDataSchema.safeParse(p.data).data;
    if (p.kind !== "menu" || !data) return [];
    // A menu that does not read as a menu any more counts as changed.
    const items = MenuProposalDataSchema.shape.before.safeParse(menus.get(data.menuId)?.items).data;
    return items && sameItems(items, data.before) ? [] : [p.id];
  });
}

/** The changes whose post or page changed (or went to the trash) since the AI read it. One query per kind in use. */
async function oldChanges(deps: Deps, rows: Proposal[], kind: ChangeKind): Promise<string[]> {
  const changes = rows.flatMap((p) => {
    const data = p.kind === kind ? PROPOSAL_DATA[kind].safeParse(p.data).data : undefined;
    return data ? [{ id: p.id, data }] : [];
  });
  const times = await changeTimes(
    deps.db,
    CHANGE_KINDS[kind],
    changes.map((c) => c.data.targetId),
  );
  return changes.filter((c) => times.get(c.data.targetId) !== c.data.base).map((c) => c.id);
}

export async function oldOnes(deps: Deps, actor: Actor, rows: Proposal[]): Promise<Set<string>> {
  return new Set([
    ...(await oldMenus(deps, actor, rows)),
    ...(await oldChanges(deps, rows, "post_change")),
    ...(await oldChanges(deps, rows, "page_change")),
  ]);
}

export type ListedProposal = Proposal & { old: boolean };
export const withOld = async (deps: Deps, actor: Actor, rows: Proposal[]): Promise<ListedProposal[]> => {
  const old = await oldOnes(deps, actor, rows);
  return rows.map((p) => ({ ...p, old: old.has(p.id) }));
};
