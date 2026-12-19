import type { Menu, MenuItem, SiteChange } from "@pagewell/schemas";
import { refuse } from "./edit.js";

export type MenuChange = Extract<SiteChange, { menu: string }>;

// Menu links have no ids: they are addressed by place, [2] or [2, 0] for the first link below the third one.

type Link = MenuItem | MenuItem["children"][number];
const NOWHERE = "There is no menu link at this place";

/** The list a place is in: the menu itself, or the links below one. */
function listAt(items: MenuItem[], at: number[]): Link[] | undefined {
  return at.length === 1 ? items : items[at[0] as number]?.children;
}

/** A copy of the menu where `edit` changed the list that `at` is in. */
function editList(items: MenuItem[], at: number[], i: number, edit: (list: Link[], n: number) => Link[]) {
  const list = listAt(items, at) ?? refuse(i, NOWHERE);
  const next = edit([...list], at.at(-1) as number);
  if (at.length === 1) return next as MenuItem[];
  return items.map((item, n) => (n === at[0] ? { ...item, children: next } : item));
}

function take(items: MenuItem[], at: number[], i: number) {
  const link = listAt(items, at)?.[at.at(-1) as number] ?? refuse(i, NOWHERE);
  return { link, left: editList(items, at, i, (list, n) => list.filter((_, x) => x !== n)) };
}

function put(items: MenuItem[], link: Link, to: number[], i: number) {
  if (to.length === 2 && "children" in link && link.children.length > 0) {
    return refuse(
      i,
      "A menu has two levels: this link has links below it, so it cannot go below another one",
    );
  }
  const { label, target } = link;
  const shaped = to.length === 2 ? { label, target } : { children: [], ...link };
  return editList(items, to, i, (list, n) => {
    if (n > list.length) return refuse(i, NOWHERE);
    return [...list.slice(0, n), shaped, ...list.slice(n)];
  });
}

/** The menu after one change, and the name of the link it was about. */
export function editMenu(menu: Menu, change: MenuChange, i: number): { menu: Menu; subject: string } {
  const { items } = menu;
  if (change.op === "set_menu") return { menu: { ...menu, items: change.items }, subject: menu.key };
  if (change.op === "add_menu_item") {
    const next = put(items, change.item, change.at ?? [items.length], i);
    return { menu: { ...menu, items: next }, subject: change.item.label };
  }
  const { link, left } = take(items, change.at, i);
  if (change.op === "remove_menu_item") return { menu: { ...menu, items: left }, subject: link.label };
  if (change.op === "move_menu_item") {
    return { menu: { ...menu, items: put(left, link, change.to, i) }, subject: link.label };
  }
  const changed = { ...link, ...change.item };
  const next = editList(items, change.at, i, (list, n) => list.map((x, m) => (m === n ? changed : x)));
  return { menu: { ...menu, items: next }, subject: changed.label };
}
