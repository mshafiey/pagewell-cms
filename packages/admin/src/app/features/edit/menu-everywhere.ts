import type { Locale, Menu, SiteChange } from "@pagewell/schemas";

// M2 (31.24): every language has its own menu, but a page is the same page in each. A link to a page that the owner
// removes leaves the same menu of every language in that one step, so no language keeps a link the owner took away.

/** Where this menu's links to the page are, last first: removing one never moves the place of the next. */
export function linksToPage(items: Menu["items"], page: string): number[][] {
  const opens = (t: { kind: string; id?: string }) => t.kind === "page" && t.id === page;
  const found = items.flatMap((item, n) => [
    ...(opens(item.target) ? [[n]] : []),
    ...item.children.flatMap((child, c) => (opens(child.target) ? [[n, c]] : [])),
  ]);
  // A child goes before its parent, a later link before an earlier one.
  return found.sort((a, b) => (b[0] ?? 0) - (a[0] ?? 0) || b.length - a.length || (b[1] ?? 0) - (a[1] ?? 0));
}

/** The removals in the other languages' menus of the same key. */
export function removeInOtherMenus(
  menu: string,
  page: string,
  others: readonly { locale: Locale; items: Menu["items"] }[],
): SiteChange[] {
  return others.flatMap(({ locale, items }) =>
    linksToPage(items, page).map((at): SiteChange => ({ op: "remove_menu_item", menu, locale, at })),
  );
}

/** A removed link's removals in the other languages' menus that have it, with the version of each menu read. */
export function removeEverywhere(
  menu: string,
  page: string,
  menus: readonly ({ locale: Locale; rev: string; items: Menu["items"] } | null)[],
): { changes: SiteChange[]; seen: Record<string, string> } {
  const found = menus.flatMap((m) => (m && linksToPage(m.items, page).length ? [m] : []));
  const seen = Object.fromEntries(found.map((m) => [`menu:${menu}:${m.locale}`, m.rev]));
  return { changes: removeInOtherMenus(menu, page, found), seen };
}
