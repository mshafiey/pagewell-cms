import { type Deps, findPreviewPage, findPreviewPost, openPreviewLink } from "@pagewell/core";
import {
  bodyMediaIds,
  buildSiteView,
  findLiveTheme,
  listLiveCards,
  livePageData,
  liveSiteRows,
  loadStoredSettings,
  pageBlocks,
} from "@pagewell/core/public";
import { href, type LiveTheme, postRouteData, type Seo, STARTER_LIVE } from "@pagewell/render";
import type { Locale } from "@pagewell/schemas";
import { drawWith } from "../public/draw.js";

// A guest preview (ADR 0041): one draft drawn the way its public page will look, for a person who has the
// secret link. The rest of the page (menus, texts, theme, lists) is the live site, never the site preview,
// so a link shows that one draft and nothing else that is not live. `null` = not found, whatever the cause.

type Target = NonNullable<Awaited<ReturnType<typeof openPreviewLink>>>;

/** The live site in the link's language, with the photos the draft shows. */
async function liveSite(deps: Deps, locale: Locale, extraMedia: readonly string[]) {
  const [{ settings }, themeRow] = await Promise.all([loadStoredSettings(deps), findLiveTheme(deps)]);
  if (!settings.locales.includes(locale)) return null;
  const rows = liveSiteRows(deps, settings);
  const { site } = await buildSiteView(deps, locale, rows, { origin: "", extraMedia });
  const theme: LiveTheme = themeRow ? { files: themeRow.files, updatedAt: themeRow.updatedAt } : STARTER_LIVE;
  return { site, rows, theme };
}

async function drawPost(deps: Deps, id: string, locale: Locale): Promise<string | null> {
  const found = await findPreviewPost(deps, id, locale);
  if (!found) return null;
  const { post, tags } = found;
  const live = await liveSite(deps, locale, bodyMediaIds(post.body.content));
  if (!live) return null;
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
  if (!page) return null;
  const { blocks, mediaIds } = pageBlocks(page.blocks);
  const live = await liveSite(deps, locale, mediaIds);
  if (!live) return null;
  const url = href(locale, page.isHome ? [] : [page.slug]);
  const seo: Seo = { title: page.seoTitle ?? page.title, path: url, noindex: true };
  const input = { id: page.id, title: page.title, url, isHome: page.isHome, blocks };
  const made = await livePageData(deps, live.site, live.rows, input);
  return drawWith(live.theme, made, seo, page.isHome ? "home" : "page");
}

/** The page a guest link shows now, or null for a wrong, ended or revoked link, or a draft that is gone. */
export async function drawGuestPreview(deps: Deps, token: string): Promise<string | null> {
  const target: Target | null = await openPreviewLink(deps, token);
  if (!target) return null;
  const locale = target.locale as Locale;
  return target.kind === "post"
    ? drawPost(deps, target.targetId, locale)
    : drawPage(deps, target.targetId, locale);
}
