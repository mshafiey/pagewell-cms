import {
  type Deps,
  findPreviewPage,
  findPreviewPost,
  openPreviewLink,
  viewPreviewItem,
} from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import {
  bodyMediaIds,
  buildSiteView,
  findLiveTheme,
  itemPages,
  listLiveCards,
  livePageData,
  liveSiteRows,
  loadStoredSettings,
  pageBlocks,
} from "@pagewell/core/public";
import { href, type LiveTheme, postRouteData, type Seo, STARTER_LIVE } from "@pagewell/render";
import type { Locale, Page, PageTranslation, Settings } from "@pagewell/schemas";
import { drawWith } from "../public/draw.js";
import { itemDrawing } from "../public/item-pages.js";

// A guest preview (ADR 0041): one draft drawn the way its public page will look, for a person who has the
// secret link. The rest of the page (menus, texts, theme, lists) is the live site, never the site preview,
// so a link shows that one draft and nothing else that is not live. `null` = not found, whatever the cause.

type Target = NonNullable<Awaited<ReturnType<typeof openPreviewLink>>>;

/** The live site in the link's language, with the photos the draft shows. `known`: settings already read. */
async function liveSite(deps: Deps, locale: Locale, extraMedia: readonly string[], known?: Settings) {
  const [settings, themeRow] = await Promise.all([
    known ?? loadStoredSettings(deps).then((s) => s.settings),
    findLiveTheme(deps),
  ]);
  const rows = liveSiteRows(deps, settings);
  const { site, localeOk } = await buildSiteView(deps, locale, rows, { origin: "", extraMedia });
  const theme: LiveTheme = themeRow ? { files: themeRow.files, updatedAt: themeRow.updatedAt } : STARTER_LIVE;
  return { site, rows, theme, localeOk };
}

async function drawPost(deps: Deps, id: string, locale: Locale): Promise<string | null> {
  const found = await findPreviewPost(deps, id, locale);
  if (!found) return null;
  const { post, tags } = found;
  const live = await liveSite(deps, locale, bodyMediaIds(post.body.content));
  if (!live.localeOk) return null;
  const cards = post.categoryId
    ? await listLiveCards(deps, locale, { categoryId: post.categoryId, limit: 4 })
    : [];
  const seo: Seo = {
    title: post.seoTitle ?? post.title,
    path: href(locale, [post.slug]),
    type: "article",
    noindex: true,
  };
  const data = postRouteData(live.site, post, { tags: tags.map((name) => ({ name })), cards });
  return drawWith(live.theme, { site: live.site, data }, seo, "post");
}

async function drawPage(deps: Deps, id: string, locale: Locale): Promise<string | null> {
  const page = await findPreviewPage(deps, id, locale);
  return page ? drawDraftPage(deps, page, locale) : null;
}

type DraftPage = Pick<Page, "id" | "isHome"> &
  Pick<PageTranslation, "title" | "slug" | "blocks"> & { seoTitle?: string | null | undefined };

/** One draft page on the live site; null when the site does not have the language. The caller checked who may see it. */
export async function drawDraftPage(
  deps: Deps,
  page: DraftPage,
  locale: Locale,
  known?: Settings,
): Promise<string | null> {
  const { blocks, mediaIds } = pageBlocks(page.blocks);
  const live = await liveSite(deps, locale, mediaIds, known);
  if (!live.localeOk) return null;
  const url = href(locale, page.isHome ? [] : [page.slug]);
  const seo: Seo = { title: page.seoTitle ?? page.title, path: url, noindex: true };
  const input = { id: page.id, title: page.title, url, isHome: page.isHome, blocks };
  const made = await livePageData(deps, live.site, live.rows, input);
  return drawWith(live.theme, made, seo, page.isHome ? "home" : "page");
}

/** A draft plugin item drawn by its type's public page: the same view, template and data rules. */
async function drawItemDraft(deps: Deps, plugins: PluginRegistry, id: string, locale: Locale) {
  const { settings } = await loadStoredSettings(deps);
  const found = await viewPreviewItem(deps, settings, itemPages(plugins), id, locale);
  if (!found) return null;
  const load = (media: readonly string[]) => liveSite(deps, locale, media, settings);
  const d = await itemDrawing(load, settings, found.entry, locale, found);
  if (!d) return null;
  // The live page's own drawing minus its plugin head tags, as for the other guest previews.
  return drawWith(d.live.theme ?? STARTER_LIVE, d.data(), { ...d.seo, noindex: true }, d.kind);
}

/** The page a guest link shows now, or null for a wrong, ended or revoked link, or a draft that is gone. */
export async function drawGuestPreview(
  deps: Deps,
  token: string,
  plugins: PluginRegistry = [],
): Promise<string | null> {
  const target: Target | null = await openPreviewLink(deps, token);
  if (!target) return null;
  const locale = target.locale as Locale;
  if (target.kind === "item") return drawItemDraft(deps, plugins, target.targetId, locale);
  return target.kind === "post"
    ? drawPost(deps, target.targetId, locale)
    : drawPage(deps, target.targetId, locale);
}
