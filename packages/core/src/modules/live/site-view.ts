import {
  href,
  type Mark,
  type MediaRef,
  mark,
  mediaSrcset,
  mediaUrl,
  type RenderContext,
  type SiteCategory,
  type SiteView,
  shareImageUrl,
} from "@pagewell/render";
import type { Brand, CategoryColor, CategoryIcon, List, Locale, Menu, Settings } from "@pagewell/schemas";
import { pluginWordsIn } from "../../plugins/words.js";
import { siteTextsOf } from "../../widgets/site-texts.js";
import { liveBrand } from "../settings/settings.defaults.js";
import { findLiveLists } from "./lists.repo.js";
import { listCategoryNames } from "./live.items.js";
import type { ReadDeps } from "./live.rules.js";
import { findSiteMenus, listLiveMedia } from "./live.site.js";
import { menuLinks } from "./site-links.js";

// The shared part of every public page in one language, read from published rows and ready for the
// page renderer. The site preview hands in its own rows (the same rows with its changes on top).

export type SiteMenus = { main: Menu["items"]; footer: Menu["items"] };
export type StoredList = { id: string; data: List };

/**
 * The rows that can differ between the live site and its preview. `pageSlugs`: the address of each
 * page the preview changed, null = not there (any more).
 */
export type SiteRows = {
  settings: Settings;
  brand: Brand;
  menus: (locale: Locale) => Promise<SiteMenus> | SiteMenus;
  pageSlugs?: ReadonlyMap<string, string | null>;
  /** The lists with these ids; a missing one is left out. */
  lists: (ids: readonly string[]) => Promise<readonly StoredList[]>;
};

/** The live site's rows: its settings, brand, menus and lists as visitors see them. */
export function liveSiteRows(deps: ReadDeps, settings: Settings): SiteRows {
  return {
    settings,
    brand: liveBrand(settings),
    menus: (locale) => findSiteMenus(deps, locale),
    lists: async (ids) => (await findLiveLists(deps, ids)).map((r) => ({ id: r.id, data: r.data as List })),
  };
}

const withSrcset = (srcset: string | undefined) => (srcset ? { srcset } : {});

/** Photos by id with their address, size and alt text in one language. One query. */
export async function loadMedia(
  deps: ReadDeps,
  locale: Locale,
  ids: readonly string[],
): Promise<Record<string, MediaRef>> {
  const rows = await listLiveMedia(deps, locale, [...new Set(ids)]);
  return Object.fromEntries(
    rows.map((m) => [
      m.id,
      {
        url: mediaUrl(m.key),
        ...withSrcset(mediaSrcset(m.key, m.width, m.variants)),
        ...(m.variants.includes(1600) && { share: shareImageUrl(m.key, m.variants) }),
        ...(m.alt && { alt: m.alt }),
        ...(m.width && { width: m.width }),
        ...(m.height && { height: m.height }),
      },
    ]),
  );
}

const siteName = (settings: Settings, locale: Locale) =>
  (
    settings.siteName.find((n) => n.locale === locale) ??
    settings.siteName.find((n) => n.locale === settings.defaultLocale)
  )?.name ?? "";

/** The site texts, each with its address in pick mode. */
function siteTexts(settings: Settings, locale: Locale, m: Mark): RenderContext["siteTexts"] {
  const texts = siteTextsOf(settings, locale);
  if (!texts) return undefined;
  return Object.fromEntries(
    Object.entries(texts).map(([key, text]) => [key, text && m(text, `texts.${key}`)]),
  );
}

async function categoriesOf(deps: ReadDeps, locale: Locale, m: Mark) {
  const rows = await listCategoryNames(deps, locale);
  return new Map<string, SiteCategory>(
    rows.map((r) => [
      r.id,
      {
        name: m(r.name, `category:${r.id}.name`),
        slug: r.slug,
        icon: r.icon as CategoryIcon | null,
        color: r.color as CategoryColor | null,
      },
    ]),
  );
}

export type SiteOptions = {
  /** The site's address, for links in the head. */
  origin: string;
  /** Photos the page itself shows. */
  extraMedia?: readonly string[];
  /** The editor's preview: every part carries its address. */
  pick?: boolean;
  /** The public key of the captcha, for the visitor forms. */
  captchaSiteKey?: string;
  /** A local site without that key: its visitor forms send with no bot check. */
  captchaOff?: true;
};

/**
 * The shared part of every page in one language: brand, menus, categories and photos. Three queries
 * (categories, menu slugs, photos) plus what `rows.menus` reads. A language the site does not use
 * falls back to the main one (`localeOk: false`).
 */
export async function buildSiteView(
  deps: ReadDeps,
  asked: Locale | undefined,
  rows: SiteRows,
  { origin, extraMedia = [], pick = false, captchaSiteKey, captchaOff }: SiteOptions,
): Promise<{ site: SiteView; localeOk: boolean }> {
  const { settings, brand } = rows;
  const m: Mark = pick ? mark : (text) => text;
  const localeOk = asked !== undefined && settings.locales.includes(asked);
  const locale = localeOk ? asked : settings.defaultLocale;
  const categories = await categoriesOf(deps, locale, m);
  const [menus, media] = await Promise.all([
    menuLinks(deps, locale, rows, categories, m),
    loadMedia(deps, locale, [...(brand.look.logo ? [brand.look.logo] : []), ...extraMedia]),
  ]);
  const texts = siteTexts(settings, locale, m);
  const ctx: RenderContext = {
    locale,
    site: { name: siteName(settings, locale), url: origin },
    ...(texts && { siteTexts: texts }),
    appWords: pluginWordsIn(settings.plugins, locale),
    menu: menus.main,
    footerMenu: menus.footer,
    links: { home: href(locale), search: href(locale, ["search"]) },
    defaultLocale: settings.defaultLocale,
    media,
    ...(settings.verification &&
      Object.keys(settings.verification).length > 0 && {
        verification: settings.verification,
      }),
    ...(captchaSiteKey && { captchaSiteKey }),
    ...(captchaOff && { captchaOff }),
    ...(pick && { pick }),
  };
  return { site: { settings, brand, ctx, categories }, localeOk };
}
