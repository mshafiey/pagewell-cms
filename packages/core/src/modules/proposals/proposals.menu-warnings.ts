import type { MenuProposalData, Proposal } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { requirePermission } from "../../permissions/permissions.js";
import { type LinkTarget, linkTargets } from "../menus/menus.repo.js";
import {
  added,
  duplicateLines,
  type Found,
  linkedIds,
  loadTargets,
  noVersionLine,
  removedLines,
  targets,
  titleIn,
} from "./proposals.menu-links.js";

// A menu is one row per language. The AI's answer says what its proposal leaves out, so it can
// propose the same change in every language and make a missing translation first .

/** A page or post already sent waits for the owner; only a draft is sent with submit_for_review. */
const notLiveLine = (kind: string, title: string, inReview: boolean) =>
  inReview
    ? `the ${kind} ${title} waits for the owner's approval: visitors see this link only after it is published`
    : `the ${kind} ${title} is not live yet: visitors see this link only after it is published (submit_for_review)`;

/**
 * Linked pages and posts with no translation in the menu's language, or not live yet (visitors see the
 * link only once it is published; only for a link this proposal adds).
 */
function linkWarnings(data: MenuProposalData, found: Found): string[] {
  const { items, locale } = data;
  const isNew = new Set(added(data));
  const out: string[] = [];
  for (const kind of ["page", "post"] as const) {
    for (const id of linkedIds(items, kind)) {
      const item = found[kind].get(id);
      if (!item) continue;
      const title = titleIn(item, locale);
      // A new link with no version is refused; one the live menu has already is named here.
      if (!item.locales.has(locale)) out.push(noVersionLine(kind, title, locale));
      if (!item.live && isNew.has(`${kind}:${id}`)) out.push(notLiveLine(kind, title, item.inReview));
    }
  }
  return out;
}

/** A linked page or post visitors do not see yet, named in the menu's language. */
export type NotLiveLink = { type: "page" | "post"; id: string; title: string };

/** Which linked pages and posts to name: by the target, and whether this proposal adds the link. */
type LinkPick = (target: LinkTarget, isNew: boolean) => boolean;

/** For the owner's card: every linked page or post visitors do not see yet. */
export const hiddenFromVisitors: LinkPick = (target) => !target.live;

/** For the AI: only a link this proposal adds whose page or post waits for review. */
export const approveFirst: LinkPick = (target, isNew) => isNew && target.inReview;

/**
 * Per menu proposal, its linked pages and posts that `pick` names (2 queries at most). A proposal with none
 * is left out.
 */
export async function notLiveLinks(
  deps: Deps,
  proposals: Proposal[],
  pick: LinkPick,
): Promise<Map<string, NotLiveLink[]>> {
  const menus = proposals.flatMap((p) =>
    p.kind === "menu" ? [{ id: p.id, data: p.data as MenuProposalData }] : [],
  );
  const found = new Map<string, LinkTarget>();
  for (const kind of ["page", "post"] as const) {
    const ids = linkedIds(
      menus.flatMap((m) => m.data.items),
      kind,
    );
    if (ids.length === 0) continue;
    for (const [id, target] of await linkTargets(deps.db, kind, ids)) found.set(`${kind}:${id}`, target);
  }
  const out = new Map<string, NotLiveLink[]>();
  for (const { id, data } of menus) {
    const isNew = new Set(added(data));
    const links = [...targets(data.items)].flatMap((key) => {
      const target = found.get(key);
      const [type, t] = key.split(":") as ["page" | "post", string];
      if (!target || !pick(target, isNew.has(key))) return [];
      return [{ type, id: t, title: target.titles.get(data.locale) ?? target.title }];
    });
    if (links.length > 0) out.set(id, links);
  }
  return out;
}

/** The warnings about the links themselves, for a menu sent into the site preview; never throws. */
export async function menuLinkWarnings(deps: Deps, actor: Actor, data: MenuProposalData): Promise<string[]> {
  requirePermission(actor, "taxonomy:read");
  const found = await loadTargets(deps, data.items).catch(() => null);
  const own = [...removedLines(data), ...duplicateLines(data.items)];
  return found ? [...own, ...linkWarnings(data, found)] : own;
}
