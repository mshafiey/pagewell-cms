import { AppError, requirePermission } from "@pagewell/core";
import {
  bodyMediaIds,
  buildSiteData,
  findLivePost,
  liveSiteRows,
  loadMedia,
  loadStoredSettings,
} from "@pagewell/core/public";
import type { McpRender } from "@pagewell/mcp";
import { renderRichText, routeData, siteMap } from "@pagewell/render";
import { drawThemePage } from "./theme-preview.js";

/**
 * The page renderer the MCP server gets: `preview_theme` draws with the site preview, `get_site_data`
 * reads the live website (published rows only) as a theme's templates see it. Editors only.
 */
export const mcpRender: McpRender = {
  drawThemePage,
  async readSiteData({ deps, actor, siteOrigin }, { language, route }) {
    requirePermission(actor, "pages:edit");
    const { settings } = await loadStoredSettings(deps);
    const locale = language ?? settings.defaultLocale;
    if (!settings.locales.includes(locale)) {
      throw new AppError("validation", "The website does not have this language", { language: ["Not used"] });
    }
    const data = await buildSiteData(deps, locale, liveSiteRows(deps, settings), {
      origin: siteOrigin ?? "",
    });
    if (!route) return siteMap(data);
    const found = await routeData(data, route, async (post) => {
      const row = await findLivePost(deps, locale, post.slug);
      if (!row) return undefined;
      const media = await loadMedia(deps, locale, bodyMediaIds(row.body.content));
      return { bodyHtml: renderRichText(row.body, { media }) };
    });
    if (!found)
      throw new AppError("not_found", "No such address in the site data: take one from the map's `routes`");
    return found;
  },
};
