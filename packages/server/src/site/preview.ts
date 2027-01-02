import { type Actor, type Deps, getSitePreview, type SitePreview, themeNow } from "@pagewell/core";
import { buildSiteView, livePageData, pageBlocks, type SiteRows } from "@pagewell/core/public";
import {
  editorExtras,
  hiddenIds,
  href,
  type LiveTheme,
  NO_SCRIPTS,
  type Seo,
  STARTER_LIVE,
  sectionWrapper,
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

// The admin's site preview: pages drawn with changes that are not live yet, by the code that draws the live page.
// The private theme preview link (`theme-preview.ts`) shares its parts. Only callers that checked who may see
// drafts reach them (the admin route, the signed link).

/** A key for the parsed templates of a theme: its text, hashed (FNV-1a), so a changed draft is parsed again. */
export function themeKey(theme: Theme): string {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(theme)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `draft:${h.toString(36)}`;
}

export const asLive = (theme: Theme): LiveTheme => ({ files: theme.files, updatedAt: themeKey(theme) });

/** The preview's rows in the shape the live site reads them. */
export const rowsOf = ({ settings, brand, menus, pageSlugs, lists }: SitePreview): SiteRows => ({
  settings,
  brand,
  menus: () => menus,
  pageSlugs,
  lists: async () => lists,
});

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
