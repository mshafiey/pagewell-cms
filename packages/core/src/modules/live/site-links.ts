import { href, type Mark, type NavLink, type SiteCategory } from "@pagewell/render";
import type { Locale, Menu, MenuTarget } from "@pagewell/schemas";
import type { ReadDeps } from "./live.rules.js";
import { listContentSlugs } from "./live.site.js";
import type { SiteRows } from "./site-view.js";

type MenuItems = Menu["items"];

/**
 * The address of each target: one query per kind of content asked. Undefined = the content is
 * missing, not live or not in this language.
 */
export async function targetHrefs(
  deps: ReadDeps,
  locale: Locale,
  targets: readonly MenuTarget[],
  categories: ReadonlyMap<string, SiteCategory>,
  pageSlugs: SiteRows["pageSlugs"],
) {
  const ids = (kind: "post" | "page") => [
    ...new Set(targets.flatMap((t) => (t.kind === kind ? [t.id] : []))),
  ];
  const rows = await listContentSlugs(deps, locale, { posts: ids("post"), pages: ids("page") });
  const slugs = new Map(rows.map((r) => [r.id, r.slug]));
  const homeId = rows.find((r) => r.isHome)?.id;
  for (const [id, slug] of pageSlugs ?? []) {
    if (slug) slugs.set(id, slug);
    else slugs.delete(id);
  }
  return (target: MenuTarget): string | undefined => {
    if (target.kind === "url") return target.href;
    const slug = target.kind === "category" ? categories.get(target.id)?.slug : slugs.get(target.id);
    if (!slug) return undefined;
    if (target.kind === "category") return href(locale, ["category", slug]);
    return href(locale, target.id === homeId ? [] : [slug]);
  };
}

/** The links of both menus (one slug query); links to missing content are left out. */
export async function menuLinks(
  deps: ReadDeps,
  locale: Locale,
  rows: SiteRows,
  categories: ReadonlyMap<string, SiteCategory>,
  m: Mark,
): Promise<{ main: NavLink[]; footer: NavLink[] }> {
  const menus = await rows.menus(locale);
  const all = [...menus.main, ...menus.footer].flatMap((i) => [i, ...i.children]);
  const hrefOf = await targetHrefs(
    deps,
    locale,
    all.map((i) => i.target),
    categories,
    rows.pageSlugs,
  );
  const link = (item: Omit<MenuItems[number], "children">, address: string): NavLink[] => {
    const to = hrefOf(item.target);
    return to ? [{ label: m(item.label, address), href: to }] : [];
  };
  const links = (items: MenuItems, menu: string) =>
    items.flatMap((item, i) => {
      const address = `${menu}.${i}`;
      const children = item.children.flatMap((child, n) => link(child, `${address}.${n}`));
      return link(item, address).map((l) => (item.children.length ? { ...l, children } : l));
    });
  return { main: links(menus.main, "menu:main"), footer: links(menus.footer, "menu:footer") };
}
