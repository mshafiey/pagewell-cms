// The parts of the whole site: the menus and the site texts (31.11).
import type { Locale, Menu, MenuTarget, SiteChange, SiteTexts } from "@pagewell/schemas";
import { ONE_LANGUAGE_MENU, type PartSource, type SourceContext, text } from "./part-source";

type Data = Record<string, unknown>;

/** A link of a menu (31.14): its place, a new link after or below it, and removal; in this language's menu. */
export interface MenuLinkSource {
  first: boolean;
  last: boolean;
  /** A link of the top row can have links below it. */
  canHaveBelow: boolean;
  /** The link moves; `address` is where it is then, so the panel stays on it. */
  move(by: -1 | 1): { changes: SiteChange[]; address: string };
  remove(): SiteChange[];
  add(label: string, below: boolean): { changes: SiteChange[]; address: string };
}

export function menuPart(menu: string, at: number[], data: Menu | null, c: SourceContext): PartSource {
  const [n = 0, below] = at;
  const item = data?.items[n];
  const link = below === undefined ? item : item?.children[below];
  if (!link) return {};
  const change = (item: { label?: string; target?: MenuTarget }): SiteChange[] => [
    { op: "set_menu_item", menu, locale: c.locale, at, item },
  ];
  const siblings = below === undefined ? (data?.items ?? []) : (item?.children ?? []);
  const i = below ?? n;
  const where = { menu, locale: c.locale };
  const menuLink: MenuLinkSource = {
    first: i === 0,
    last: i === siblings.length - 1,
    canHaveBelow: below === undefined,
    move: (by) => {
      const to = below === undefined ? [n + by] : [n, below + by];
      return {
        changes: [{ ...where, op: "move_menu_item", at, to }],
        address: `menu:${menu}.${to.join(".")}`,
      };
    },
    remove: () => [{ ...where, op: "remove_menu_item", at }],
    add: (label, into) => {
      const place = into ? [n, item?.children.length ?? 0] : below === undefined ? [n + 1] : [n, below + 1];
      const added = { label, target: { kind: "url" as const, href: "/" }, children: [] };
      return {
        changes: [{ ...where, op: "add_menu_item", item: added, at: place }],
        address: `menu:${menu}.${place.join(".")}`,
      };
    },
  };
  return {
    menuLink,
    words: { text: link.label, instead: "", set: (value) => change({ label: text(value) }) },
    link: {
      value: link.target,
      optional: false,
      note: ONE_LANGUAGE_MENU,
      set: (target) => (target ? change({ target }) : []),
    },
  };
}

export function textsPart(
  key: string,
  data: { siteName: Data[]; siteTexts?: SiteTexts },
  c: SourceContext,
): PartSource {
  const list: readonly object[] = key === "name" ? data.siteName : (data.siteTexts ?? []);
  const word = (l: Locale) => text((list as Data[]).find((t) => t.locale === l)?.[key]);
  const set = (value: unknown): SiteChange[] => [
    { op: "set_texts", locale: c.locale, texts: { [key]: text(value) } },
  ];
  return { words: { text: word(c.locale), instead: word(c.main), set } };
}
