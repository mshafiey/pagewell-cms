import {
  type Block,
  DEFAULT_AI_ACCESS,
  type Locale,
  type RichTextDoc,
  type Settings,
} from "@pagewell/schemas";
import { ctx } from "./fixtures.test-utils.js";
import { platformData } from "./platform.js";
import { categoryRouteData, pageData, postRouteData } from "./route-data.js";
import { siteBase } from "./site-data.js";
import type { CardRow, SiteView } from "./types.js";

// Test data only: a small site in one RTL and one LTR language, with every route type.

const LOCALES: Locale[] = ["en", "fa"];

export const SETTINGS: Settings = {
  siteName: [
    { locale: "en", name: "My site" },
    { locale: "fa", name: "سایت من" },
  ],
  locales: LOCALES,
  defaultLocale: "en",
  brand: { look: { accent: "#2456d6", base: "white", font: "modern", size: "md", corners: "soft" } },
  featureFlags: {},
  plugins: {},
  verification: {},
  aiAccess: DEFAULT_AI_ACCESS,
  pluginSettings: {},
};

export const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

export function siteOf(locale: Locale): SiteView {
  return {
    settings: SETTINGS,
    brand: SETTINGS.brand ?? {
      look: { accent: "#000", base: "white", font: "modern", size: "md", corners: "soft" },
    },
    ctx: ctx(locale),
    categories: new Map([["CAT1", { name: "Walks", slug: "walks", icon: null, color: null }]]),
  };
}

export const row = (n: number, over: Partial<CardRow> = {}): CardRow => ({
  id: `PT${n}`,
  slug: `post-${n}`,
  title: `Post ${n}`,
  summary: `Summary ${n}`,
  publishedAt: `2026-11-0${n}T10:00:00.000Z`,
  categoryId: "CAT1",
  coverKey: n === 1 ? "media/2026/11/a.webp" : null,
  coverWidth: n === 1 ? 800 : null,
  coverHeight: n === 1 ? 600 : null,
  ...over,
});

const BLOCKS: Block[] = [
  { id: "B1", type: "hero", data: { heading: "Hello", subheading: "Words" } },
  { id: "B2", type: "latest-posts", data: { heading: "New", count: 2 } },
  { id: "B3", type: "faq", data: { heading: "Questions", items: [{ question: "Why?", answer: "So." }] } },
  { id: "B4", type: "newsletter", data: { heading: "Letters", body: "" } },
];

/** The site data of each route type, as the server makes it. */
export function routesOf(locale: Locale) {
  const site = siteOf(locale);
  const pw = platformData(site.ctx, `/${locale}/search/`);
  const page = { id: "PG1", title: "Home", url: `/${locale}/`, isHome: true, blocks: BLOCKS };
  const newest = new Map([["", [row(1), row(2)]]]);
  const category = { id: "CAT1", name: "Walks", url: `/${locale}/category/walks/` };
  const view = { tags: [], pages: [{ n: 1, href: category.url, current: true }] };
  const post = { ...row(1), body: doc("Body"), authorName: "Sam" };
  const search = { action: `/${locale}/search/`, query: "walk", hits: [], more: null };
  return {
    site,
    routes: {
      home: { ...pageData(site, page, newest), pw },
      page: { ...pageData(site, { ...page, isHome: false, title: "About" }), pw },
      post: {
        ...postRouteData(site, post, { tags: [{ name: "rain" }], cards: [row(2)], older: row(2) }),
        pw,
      },
      category: { ...categoryRouteData(site, category, [row(1), row(2)], 2, view), pw },
      search: { ...siteBase(site), search, pw },
      "not-found": { ...siteBase(site), pw },
    },
  };
}
