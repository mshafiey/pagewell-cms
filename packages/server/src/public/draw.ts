import { type Logger, pluginHeadTags, themeWithBlocks } from "@pagewell/core/public";
import {
  type EachItem,
  href,
  type LiveTheme,
  platformData,
  renderPage,
  renderUnderConstruction,
  type Seo,
  type SiteView,
  STARTER_LIVE,
  TemplateError,
} from "@pagewell/render";
import type { RouteType } from "@pagewell/schemas";

/** What every drawn page needs: the shared site part and the site's live theme (none: the starter theme). */
export type DrawSite = { site: SiteView; theme: LiveTheme | undefined };
/** A route's data and the site it was made with (a page's sections add their lists and photos to it). */
export type RouteData = { site: SiteView; data: Record<string, unknown> };

/** One page drawn with `theme`, with the platform's own data (`pw`); throws when the theme cannot draw it. */
export function drawWith(
  theme: LiveTheme,
  { site, data }: RouteData,
  seo: Seo,
  type: RouteType,
  options: { query?: string; each?: EachItem } = {},
): string {
  const pw = platformData(site.ctx, href(site.ctx.locale, ["search"]), options.query ?? "");
  // The blocks of the plugins that are on come with the theme; an off plugin's sections draw nothing.
  const drawn = themeWithBlocks(theme, site.settings.plugins);
  return renderPage(drawn, site, seo, type, { ...data, pw }, options.each);
}

/** Live pages only (never the admin preview): the <head> tags of the plugins that are on. */
function withHeadTags({ site, data }: RouteData, log: Logger): RouteData {
  const refused = (plugin: string) => log.warn("plugin head tags refused", { plugin });
  return { site: { ...site, ctx: { ...site.ctx, headTags: pluginHeadTags(site.settings, refused) } }, data };
}

/**
 * One page drawn with the theme, or "under construction": for a new site before its first theme, and
 * when the theme fails on this page (parts used too often for this data), so the site stays up.
 * `data` is made only when it is needed: its reads cost queries.
 */
export async function drawPage(
  { site, theme }: DrawSite,
  seo: Seo,
  type: RouteType,
  data: () => Promise<RouteData> | RouteData,
  log: Logger,
  query = "",
): Promise<string> {
  if (!theme && site.settings.construction) return renderUnderConstruction(site.ctx, seo);
  const made = withHeadTags(await data(), log);
  try {
    return drawWith(theme ?? STARTER_LIVE, made, seo, type, { query });
  } catch (e) {
    if (!(e instanceof TemplateError)) throw e;
    log.warn("theme failed to render", { route: type, reason: e.message });
    return renderUnderConstruction(site.ctx, seo);
  }
}
