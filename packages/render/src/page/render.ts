import { dirOf } from "@pagewell/i18n";
import type { Brand, RouteType, ThemeFiles, ThemeWords } from "@pagewell/schemas";
import { playerScript } from "../internal/embed-player.js";
import { html, raw, toHtml } from "../internal/html.js";
import { type EachItem, type Parts, parseTemplate, renderTemplate } from "../theme-engine.js";
import { brandCss } from "./brand.js";
import { PLATFORM_CSS } from "./css.js";
import { headTagsHtml } from "./head-tags.js";
import { placeMarks } from "./pick.js";
import { PLATFORM_TEMPLATES } from "./platform.js";
import { seoTags, verificationTags } from "./seo.js";
import { readThemeWords, themeWordsIn } from "./theme-words.js";
import type { RenderContext, Seo } from "./types.js";
import { UI } from "./words.js";

// A page drawn with the site's theme: the platform writes <html>, <head> (SEO, the CSS) and <body>;
// the theme's `layout.html` fills the body, with the route's template as its `{{>body}}` part.

/** A theme as it is live: its files and when they last changed (the key of the parsed copy). */
export type LiveTheme = { files: ThemeFiles; updatedAt: string };

type Parsed = { key: string; parts: Parts; words: ThemeWords };
/** Parsed templates and words of the live theme, kept in memory until the theme changes. */
let parsed: Parsed | undefined;

function parsedOf(theme: LiveTheme): Parsed {
  if (parsed?.key !== theme.updatedAt) {
    const own = Object.entries(theme.files).flatMap(([name, src]) =>
      name.endsWith(".html") ? [[name.slice(0, -5), parseTemplate(src)] as const] : [],
    );
    // `checkTheme` refuses a bad `words.json` before a theme is saved; one that slipped past adds no words.
    const read = readThemeWords(theme.files);
    const words = "words" in read ? read.words : {};
    parsed = { key: theme.updatedAt, parts: { ...Object.fromEntries(own), ...PLATFORM_TEMPLATES }, words };
  }
  return parsed;
}

/** The fixed words of this page: Pagewell's, with the theme's own in this language on top (ADR 0060). */
const withThemeWords = (
  data: Record<string, unknown>,
  words: ThemeWords,
  locale: RenderContext["locale"],
) => {
  const own = themeWordsIn(words, locale);
  if (Object.keys(own).length === 0) return data;
  return { ...data, words: { ...(data.words as Record<string, string> | undefined), ...own } };
};

/** A route type, or a plugin item page's own template (`item-<base>`, `items-<base>`, ADR 0042). */
export type PageKind = RouteType | `item-${string}` | `items-${string}`;

/** The template of a route: the home page uses `home.html`, or `page.html` without it. */
const routeFile = (type: PageKind, parts: Parts) => (type === "home" && !parts.home ? "page" : type);

function documentOf(c: RenderContext, seo: Seo, head: string, body: string): string {
  return toHtml(html`<!doctype html>
<html lang="${c.locale}" dir="${dirOf(c.locale)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${seoTags(seo, c)}${verificationTags(c, seo)}${headTagsHtml(c.headTags)}${raw(head)}</head>
<body>${raw(body)}</body></html>`);
}

/**
 * The language switch (`pw.languages`) goes to this page's copy in each language, else that language's
 * home, through `/lang/<locale>`, which remembers the choice. `url` stays the language's home.
 */
function withSwitch(data: Record<string, unknown>, seo: Seo): Record<string, unknown> {
  const copy = new Map<string, string>((seo.alternates ?? []).map((a) => [a.locale, a.path]));
  const locales = (data.locales ?? []) as { locale: string; url: string; current?: boolean }[];
  const switchUrl = (l: (typeof locales)[number]) =>
    l.current
      ? (copy.get(l.locale) ?? l.url)
      : `/lang/${l.locale}?next=${encodeURIComponent(copy.get(l.locale) ?? l.url)}`;
  return { ...data, locales: locales.map((l) => ({ ...l, switch: { url: switchUrl(l) } })) };
}

/**
 * A whole page with the theme. `data`: the site data of this route (`siteBase` and its own part, plus
 * `pw` from `platformData`); `each`: the editor's section wrapper (`sectionWrapper`).
 */
export function renderPage(
  theme: LiveTheme,
  site: { ctx: RenderContext; brand: Brand },
  seo: Seo,
  type: PageKind,
  data: Record<string, unknown>,
  each?: EachItem,
): string {
  const c = site.ctx;
  const { parts, words } = parsedOf(theme);
  const body = parts[routeFile(type, parts)] ?? [];
  const layout = parts.layout ?? [];
  const drawn = renderTemplate(
    layout,
    withSwitch(withThemeWords(data, words, c.locale), seo),
    { ...parts, body },
    each,
  );
  // The editor's preview: the marks in the data become `data-r` addresses.
  const page = c.pick ? placeMarks(drawn) : drawn;
  // The brand comes first, then the CSS of the platform's parts, then the theme's. `checkTheme` refuses a
  // `<` in theme.css; it is escaped here too, so a theme that skipped the check cannot close the style tag.
  const own = (theme.files["theme.css"] ?? "").replaceAll("<", "\\3c ");
  const css = `${brandCss(site.brand.look, c.locale)}\n${PLATFORM_CSS}\n${own}`;
  return documentOf(c, seo, `<style>${css}</style>`, page + playerScript(page));
}

/** The page of a site without a theme yet: its name and one line, in its language. */
export function renderUnderConstruction(c: RenderContext, seo: Seo): string {
  const body = toHtml(
    html`<main style="max-inline-size:32rem;margin:20vh auto;padding:1rem;font-family:system-ui;text-align:center"><h1>${c.site.name}</h1><p>${UI[c.locale].underConstruction}</p></main>`,
  );
  return documentOf(c, { ...seo, noindex: true }, "", body);
}
