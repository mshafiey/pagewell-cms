import type { MenuItem, MenuProposalData } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { type LinkTarget, linkTargets } from "../menus/menus.repo.js";

// The links of a menu proposal, compared with the menu as it was (`before`). Used by the AI's warnings and by
// the check that refuses a link the owner's visitors could not open.

type Link = MenuItem | MenuItem["children"][number];

/** Every link of a list, children too. */
const allLinks = (items: MenuItem[]): Link[] => items.flatMap((i) => [i, ...i.children]);

/** One key per place a link goes to; an address is compared as it is. */
const keyOf = ({ target: t }: Link) => (t.kind === "url" ? `url:${t.href}` : `${t.kind}:${t.id}`);

/** The pages, posts and categories a list links to (an address differs per language, so it is not compared). */
export const targets = (items: MenuItem[]) =>
  new Set(allLinks(items).flatMap((l) => (l.target.kind === "url" ? [] : [keyOf(l)])));

/** What a proposal adds to the menu as it was. */
export const added = (data: Pick<MenuProposalData, "items" | "before">) => {
  const before = targets(data.before);
  return [...targets(data.items)].filter((t) => !before.has(t));
};

/** The page and post ids a list of menu items links to, per kind. */
export const linkedIds = (items: MenuItem[], kind: "page" | "post") => [
  ...new Set(allLinks(items).flatMap((l) => (l.target.kind === kind ? [l.target.id] : []))),
];

/** A title inside our sentence: quoted as JSON (no line breaks or loose quotes) and cut to 80 letters. */
export const quoted = (title: string) => JSON.stringify([...title].slice(0, 80).join(""));

/** A page's or post's title in the menu's language, else its first one. */
export const titleIn = (target: LinkTarget, locale: string) =>
  quoted(target.titles.get(locale) ?? target.title);

const ADD_FIRST = {
  page: "update_draft_page for a draft, change_website for a live one",
  post: "update_draft_post for a draft, propose_change for a live one",
};

/** The sentence for a linked page or post with no version in the menu's language. */
export const noVersionLine = (kind: "page" | "post", title: string, locale: string) =>
  `the ${kind} ${title} has no ${locale} version: add it first (${ADD_FIRST[kind]}), then link it`;

const labels = (links: Link[]) => links.map((l) => quoted(l.label)).join(", ");

/** The live links this proposal takes out, by their labels. */
export function removedLines(data: Pick<MenuProposalData, "items" | "before">): string[] {
  const kept = new Set(allLinks(data.items).map(keyOf));
  const gone = allLinks(data.before).filter((l) => !kept.has(keyOf(l)));
  if (gone.length === 0) return [];
  return [
    `this removes ${gone.length} of the ${allLinks(data.before).length} links of the live menu: ${labels(gone)}. If the owner did not ask for that, send the whole list again with them in it`,
  ];
}

/** Two or more links in one menu that go to the same place. */
export function duplicateLines(items: MenuItem[]): string[] {
  const byPlace = new Map<string, Link[]>();
  for (const link of allLinks(items)) byPlace.set(keyOf(link), [...(byPlace.get(keyOf(link)) ?? []), link]);
  return [...byPlace.values()]
    .filter((same) => same.length > 1)
    .map(
      (same) =>
        `${labels(same)} go to the same place, so it is in this menu ${same.length} times: keep one link unless the owner asked for more`,
    );
}

/** The pages, posts and categories the live menu links and this proposal takes out. */
export const removed = (data: Pick<MenuProposalData, "items" | "before">) => {
  const kept = targets(data.items);
  return [...targets(data.before)].filter((t) => !kept.has(t));
};

/** The linked pages and posts of a list, per kind (2 queries at most: the first 90 per kind). */
export type Found = Record<"page" | "post", Map<string, LinkTarget>>;

export async function loadTargets(deps: Deps, items: MenuItem[]): Promise<Found> {
  const load = async (kind: "page" | "post") => {
    const ids = linkedIds(items, kind);
    return ids.length === 0 ? new Map<string, LinkTarget>() : linkTargets(deps.db, kind, ids);
  };
  const [page, post] = await Promise.all([load("page"), load("post")]);
  return { page, post };
}

/** The page or post behind a `targets` key ("page:<id>"); a category or address has none. */
export const targetOf = (found: Found, key: string) => {
  const [kind, id] = key.split(":");
  return kind === "page" || kind === "post" ? found[kind].get(id ?? "") : undefined;
};
