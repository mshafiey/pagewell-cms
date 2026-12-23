import { slugify } from "@pagewell/i18n";
import { type Locale, MENU_LABEL_MAX, type Menu, type PagePart, type SiteChange } from "@pagewell/schemas";

// S6 (31.24): a page that was never applied has no visitors yet, so its first title may still name it. While the
// owner writes it, the page's address and its menu link (still the starting words) follow, in that language.

/** A page that is new in the test preview: its language's main menu, and the addresses other pages have. */
export interface NewPage {
  items: Menu["items"];
  slugs: readonly string[];
  /** The menu's part and version these items came from: a renamed link is found by its place in them. */
  menu?: { key: string; rev: string };
}

/** An address made by a template or "New page" (`page-7m80y7`), or one made from the title. */
const madeFor = (slug: string, title: string, locale: Locale) =>
  /-[0-9a-z]{6}$/.test(slug) || slug === slugify(title, locale);

export function pageTitleChanges(
  id: string,
  page: PagePart,
  title: string,
  locale: Locale,
  fresh?: NewPage | null,
): SiteChange[] {
  const before = page.translations.find((t) => t.locale === locale);
  const slug = slugify(title, locale);
  const follows = fresh && before && title.trim() && slug !== before.slug;
  const fields = {
    title,
    ...(follows &&
      madeFor(before.slug, before.title, locale) &&
      !fresh.slugs.includes(slug) &&
      slug && { slug }),
  };
  const own: SiteChange = { op: "set_page", page: id, locale, fields };
  if (!fresh || !before || !title.trim()) return [own];
  const label = title.slice(0, MENU_LABEL_MAX).trim();
  const named = (l: { label: string; target: { kind: string; id?: string } }) =>
    l.target.kind === "page" && l.target.id === id && l.label === before.title && l.label !== label;
  const links = fresh.items.flatMap((item, n) => [
    ...(named(item) ? [[n]] : []),
    ...item.children.flatMap((child, c) => (named(child) ? [[n, c]] : [])),
  ]);
  return [
    own,
    ...links.map((at): SiteChange => ({ op: "set_menu_item", menu: "main", locale, at, item: { label } })),
  ];
}

/** The addresses of the other pages in this language: a title never takes one of them. */
export const slugsIn = (
  pages: readonly { id: string; translations: readonly { locale: string; slug: string }[] }[],
  locale: Locale,
  except: string,
): string[] =>
  pages.flatMap((p) =>
    p.id === except ? [] : p.translations.filter((t) => t.locale === locale).map((t) => t.slug),
  );

/** The menus a title change renames a link in. */
export const titleMenuKeys = (changes: readonly SiteChange[]): string[] =>
  changes.flatMap((c) => (c.op === "set_menu_item" ? [`menu:${c.menu}:${c.locale}`] : []));
