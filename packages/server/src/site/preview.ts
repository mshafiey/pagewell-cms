import {
  type Actor,
  type Deps,
  getSitePreview,
  previewPageAt,
  previewRows,
  type SitePreview,
  themeNow,
} from "@pagewell/core";
import {
  buildSiteView,
  findLivePost,
  livePageData,
  loadStoredSettings,
  pageBlocks,
  type SiteRows,
} from "@pagewell/core/public";
import {
  editorExtras,
  hiddenIds,
  href,
  type LiveTheme,
  NO_SCRIPTS,
  postRouteData,
  type Seo,
  STARTER_LIVE,
  sectionWrapper,
  siteBase,
  withFirstAdd,
} from "@pagewell/render";
import {
  isListBlock,
  listWordsIn,
  type SitePreviewHtml,
  type SitePreviewQuery,
  type Theme,
} from "@pagewell/schemas";
import { drawWith } from "../public/draw.js";

// Pages drawn with changes that are not live yet: the site preview of the admin and the private theme
// preview link. Both use the code that draws the live page. Only callers that checked who may see
// drafts reach them (the admin route, the signed link).

/** A key for the parsed templates of a theme: its text, hashed (FNV-1a), so a changed draft is parsed again. */
export function themeKey(theme: Theme): string {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(theme)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `draft:${h.toString(36)}`;
}

const asLive = (theme: Theme): LiveTheme => ({ files: theme.files, updatedAt: themeKey(theme) });

/** The preview's rows in the shape the live site reads them. */
const rowsOf = ({ settings, brand, menus, pageSlugs, lists }: SitePreview): SiteRows => ({
  settings,
  brand,
  menus: () => menus,
  pageSlugs,
  lists: async () => lists,
});

/** What a preview address shows: a live post first, else the preview's page there (none: not found). */
async function previewTarget(deps: Deps, path: string) {
  const { settings } = await loadStoredSettings(deps);
  const [first, slug] = path.split("/").filter(Boolean);
  const locale = settings.locales.find((l) => l === first) ?? settings.defaultLocale;
  const post = slug ? await findLivePost(deps, locale, slug) : undefined;
  const pageId = slug && !post ? await previewPageAt(deps, locale, slug) : undefined;
  return { locale, slug, post, pageId };
}

/**
 * One page drawn with `theme` and the site preview (changed pages, menus, texts and lists on top of
 * the live ones). Posts are not in the preview: a live post first, as on the public site.
 */
export async function drawThemePage(deps: Deps, theme: Theme, path: string): Promise<string> {
  const { locale, slug, post, pageId } = await previewTarget(deps, path);
  const preview = await previewRows(deps, { page: pageId ?? "front", locale });
  const own = slug && !pageId ? null : preview.page;
  const { blocks, mediaIds } = pageBlocks(own?.blocks ?? []);
  const rows = rowsOf(preview);
  const { site } = await buildSiteView(deps, locale, rows, { origin: "", extraMedia: mediaIds });
  const seo: Seo = { title: own?.title || site.ctx.site.name, path, noindex: true };
  const live = asLive(theme);
  if (post)
    return drawWith(live, { site, data: postRouteData(site, post, { tags: [], cards: [] }) }, seo, "post");
  if (slug && !own) return drawWith(live, { site, data: { ...siteBase(site), path } }, seo, "not-found");
  const isHome = !slug || own?.isHome === true;
  const url = href(locale, isHome ? [] : [own?.slug ?? slug]);
  const page = { id: own?.id ?? "front", title: own?.title ?? "", url, isHome, blocks };
  return drawWith(live, await livePageData(deps, site, rows, page), seo, isHome ? "home" : "page");
}

/** One page of the admin's site preview: every word and section carries its address, and no script runs. */
export async function drawSitePreview(
  deps: Deps,
  actor: Actor,
  query: SitePreviewQuery,
): Promise<SitePreviewHtml> {
  const preview = await getSitePreview(deps, actor, query);
  const { page, seen, lists } = preview;
  const { locale } = query;
  const isFront = !page || page.isHome;
  const { blocks, mediaIds } = pageBlocks(page?.blocks ?? [], { withHidden: true });
  const rows = rowsOf(preview);
  const { site } = await buildSiteView(deps, locale, rows, { origin: "", pick: true, extraMedia: mediaIds });
  const seo: Seo = {
    title: page?.title || site.ctx.site.name,
    path: href(locale, isFront || !page ? [] : [page.slug]),
    noindex: true,
  };
  const own = { id: page?.id ?? "front", title: page?.title ?? "", url: seo.path, isHome: isFront, blocks };
  // The site's theme (its draft first), else the starter theme, as on the live site.
  const { theme } = await themeNow(deps);
  const made = await livePageData(deps, site, rows, own);
  const each = sectionWrapper(
    made.data.page.sections,
    hiddenIds(blocks),
    editorExtras(blocks, made.site.ctx),
  );
  const drawn = drawWith(theme ? asLive(theme) : STARTER_LIVE, made, seo, isFront ? "home" : "page", {
    each,
  });
  const html = made.data.page.sections.length ? drawn : withFirstAdd(drawn);
  const { defaultLocale } = rows.settings;
  return {
    html: html.replace("<head>", `<head>${NO_SCRIPTS}`),
    page: page?.id ?? "front",
    title: page?.title ?? "",
    sections: blocks.map((b) => ({ id: b.id, type: b.type, ...(isListBlock(b) && { list: b.data.listId }) })),
    lists: lists.map(({ id, data }) => ({
      id,
      type: data.type,
      name: listWordsIn(data.texts, "name", { locale, defaultLocale }).name ?? "",
    })),
    seen,
  };
}
