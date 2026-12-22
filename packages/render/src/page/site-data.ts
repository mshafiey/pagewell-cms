import { formatDate, LOCALES } from "@pagewell/i18n";
import {
  type List,
  type Locale,
  listMainField,
  listNameIn,
  listWordsIn,
  SITE_DATA_VERSION,
  type SiteDataList,
} from "@pagewell/schemas";
import { brandData } from "./brand.js";
import { clock } from "./hours.js";
import { type Mark, mark } from "./pick.js";
import { photoOf } from "./sections.js";
import type { CardRow, NavLink, PostCard, SiteView } from "./types.js";
import { href, mediaSrcset, mediaUrl } from "./urls.js";
import { themeWords, UI } from "./words.js";

// The site as plain data in one language: what every route shares (`siteBase`), posts and lists.
// Made from rows the caller read (published only); a page builds only its own route's data.

/** A menu link as site data. */
export type SiteLink = { label: string; url: string; children?: SiteLink[] };
const link = (n: NavLink): SiteLink => ({
  label: n.label,
  url: n.href,
  ...(n.children && { children: n.children.map(link) }),
});

/** Owner and AI words never sit under a key that prints raw. */
export const withoutHtml = (words: Record<string, string>) =>
  Object.fromEntries(Object.entries(words).filter(([k]) => !k.endsWith("Html")));

type ListAt = { locale: Locale; defaultLocale: Locale; mark?: Mark | undefined };

/** A list's words in this language; a list that is off and hidden entries are left out. `mark`: pick mode. */
function listData(id: string, list: List, at: ListAt): SiteDataList | undefined {
  if (list.off) return undefined;
  const { mark } = at;
  const words = (texts: Record<string, string>, address: string) =>
    mark ? Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, mark(v, `${address}.${k}`)])) : texts;
  const head = words(listWordsIn(list.texts, "name", at), `list:${id}`);
  const name = listNameIn(list.texts, at.locale, at.defaultLocale);
  return {
    id,
    type: list.type,
    name: mark ? mark(name, `list:${id}.name`) : name,
    ...(head.text && { text: head.text }),
    entries: list.entries
      .filter((e) => !e.hidden)
      .map((e) => ({
        id: e.id,
        ...withoutHtml(words(listWordsIn(e.texts, listMainField(list.type), at), `list:${id}.i:${e.id}`)),
      })),
  };
}

/** Every list that is on, by id, in this language. */
export function listsData(
  rows: readonly { id: string; data: List }[],
  locale: Locale,
  defaultLocale: Locale,
  mark?: Mark,
): Record<string, SiteDataList> {
  const lists: Record<string, SiteDataList> = {};
  for (const r of rows) {
    const data = listData(r.id, r.data, { locale, defaultLocale, mark });
    if (data) lists[r.id] = data;
  }
  return lists;
}

/** A post row as a card: its address, category and cover; in pick mode its words carry their addresses. */
export function cardOf(site: SiteView, row: CardRow): PostCard {
  const { locale } = site.ctx;
  const m: Mark = site.ctx.pick ? mark : (text) => text;
  const cat = row.categoryId ? site.categories.get(row.categoryId) : undefined;
  const srcset = row.coverKey
    ? mediaSrcset(row.coverKey, row.coverWidth, row.coverVariants ?? [])
    : undefined;
  return {
    href: href(locale, [row.slug]),
    title: m(row.title, `post:${row.id}.title`),
    publishedAt: row.publishedAt,
    ...(row.summary && { summary: m(row.summary, `post:${row.id}.summary`) }),
    ...(cat && { kicker: cat.name }),
    ...(cat && (cat.color || cat.icon) && { category: { color: cat.color, icon: cat.icon } }),
    ...(row.coverKey && {
      cover: {
        url: m(mediaUrl(row.coverKey), `post:${row.id}.cover`),
        ...(srcset && { srcset }),
        ...(row.coverAlt && { alt: row.coverAlt }),
        ...(row.coverWidth && { width: row.coverWidth }),
        ...(row.coverHeight && { height: row.coverHeight }),
      },
    }),
  };
}

/** A post as site data: card fields, the date in words of this language and its category. */
export function postData(site: SiteView, row: CardRow) {
  const card = cardOf(site, row);
  const { id, slug, categoryId } = row;
  const cat = categoryId ? site.categories.get(categoryId) : undefined;
  const cover = photoOf(card.cover);
  return {
    id,
    slug,
    url: card.href,
    title: card.title,
    ...(card.summary && { summary: card.summary }),
    publishedAt: card.publishedAt,
    date: formatDate(card.publishedAt, site.ctx.locale),
    category:
      cat && categoryId
        ? { id: categoryId, name: cat.name, url: href(site.ctx.locale, ["category", cat.slug]) }
        : null,
    ...(cover && { cover }),
  };
}

/** The site's opening hours, Monday first; a day without hours is closed. */
function hoursData({ brand, ctx }: SiteView) {
  const { locale } = ctx;
  if (!brand.hours?.length) return [];
  return UI[locale].days.map((day, i) => {
    const h = brand.hours?.find((x) => x.day === i + 1);
    const time = h ? `${clock(h.open, locale)}–${clock(h.close, locale)}` : UI[locale].closedDay;
    return { day, time: ctx.pick ? mark(time, "look.hours") : time, closed: !h };
  });
}

/** What every route of a site shares: languages, site name and texts, menus, categories, brand and words. */
export function siteBase(site: SiteView) {
  const { locale } = site.ctx;
  return {
    version: SITE_DATA_VERSION,
    locale,
    dir: LOCALES[locale].dir,
    locales: site.settings.locales.map((l) => ({
      locale: l,
      name: LOCALES[l].nativeName,
      url: href(l),
      current: l === locale,
    })),
    site: { name: site.ctx.site.name, url: site.ctx.site.url, ...site.ctx.siteTexts },
    menus: { main: site.ctx.menu.map(link), footer: (site.ctx.footerMenu ?? []).map(link) },
    categories: [...site.categories].map(([id, c]) => ({
      id,
      name: c.name,
      url: href(locale, ["category", c.slug]),
    })),
    hours: hoursData(site),
    brand: brandData(site.brand.look, locale, site.ctx.media[site.brand.look.logo ?? ""]),
    words: themeWords(locale),
    appWords: site.ctx.appWords ?? {},
  };
}
