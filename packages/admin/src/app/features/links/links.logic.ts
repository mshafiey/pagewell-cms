// What opens when a visitor taps something: a page, a post, a category, the map, the phone or another website.
import type { Locale, MenuTarget } from "@pagewell/schemas";

type ContentKind = "page" | "post" | "category";
export interface Linkable {
  kind: ContentKind;
  id: string;
  name: string;
  /** By language: the last part of its address and its title. */
  texts: { locale: Locale; slug: string; title: string }[];
  isHome?: boolean;
}
export interface LinkOptions {
  items: Linkable[];
  /** From the site texts; "" = not written yet. */
  address: string;
  phone: string;
}
/** A row of the link picker. `site` = content of this website. */
export type LinkKind = "nothing" | "site" | "map" | "phone" | "web";

const MAP = "https://www.google.com/maps/search/?api=1&query=";
export const mapLink = (address: string) => `${MAP}${encodeURIComponent(address)}`;
/** "+49 (30) 12-34" → "tel:+49301234"; "" when there are too few digits. */
export function phoneLink(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return /^\+?\d{3,15}$/.test(digits) ? `tel:${digits}` : "";
}

export function linkKind(target: MenuTarget | null): LinkKind {
  if (!target) return "nothing";
  if (target.kind !== "url") return "site";
  if (target.href.startsWith("tel:")) return "phone";
  if (target.href === "/") return "site";
  return target.href.startsWith(MAP) ? "map" : "web";
}

/** The front page of a website that has no Home page yet. */
export const FRONT: MenuTarget = { kind: "url", href: "/" };

const decoded = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

/** A stored address as the content it leads to, so the picker can name it. Other addresses stay as they are. */
export function targetOf(href: string | undefined, { items }: Pick<LinkOptions, "items">): MenuTarget | null {
  if (!href) return null;
  const path = /^\/[^?#]*$/.exec(href)?.[0];
  if (path === undefined) return { kind: "url", href };
  const [locale, ...rest] = path.split("/").filter(Boolean).map(decoded);
  if (rest.length === 0) {
    const home = items.find((i) => i.isHome);
    return home ? { kind: "page", id: home.id } : FRONT;
  }
  const isCategory = rest.length === 2 && rest[0] === "category";
  const slug = rest.at(-1);
  const found = items.find(
    (i) =>
      (i.kind === "category") === isCategory &&
      (isCategory || rest.length === 1) &&
      i.texts.some((t) => t.locale === locale && t.slug === slug),
  );
  return found ? { kind: found.kind, id: found.id } : { kind: "url", href };
}

/**
 * The address of a target in one language. Content without this language opens in `main`, else in a language it has.
 * Undefined = the content is gone.
 */
export function hrefOf(target: MenuTarget, locale: Locale, main: Locale, { items }: LinkOptions) {
  if (target.kind === "url") return target.href === "/" ? `/${locale}/` : target.href;
  const item = items.find((i) => i.id === target.id);
  if (!item) return undefined;
  if (item.isHome) return `/${locale}/`;
  const text =
    [locale, main].map((l) => item.texts.find((t) => t.locale === l)).find(Boolean) ?? item.texts[0];
  if (!text) return undefined;
  return item.kind === "category"
    ? `/${text.locale}/category/${text.slug}/`
    : `/${text.locale}/${text.slug}/`;
}

/** What a new link says: the title of what it opens, in that language. */
export function linkTitle(target: MenuTarget, locale: Locale, { items }: LinkOptions): string | undefined {
  if (target.kind === "url") return undefined;
  const item = items.find((i) => i.id === target.id);
  return (item?.texts.find((t) => t.locale === locale)?.title || item?.name)?.slice(0, 60);
}
