import { type Deps, requirePermission, themePreviewToken } from "@pagewell/core";
import {
  type Locale,
  McpGetSiteDataInputSchema,
  McpPreviewThemeInputSchema,
  SiteDataSchema,
  type Theme,
  toJsonSchema,
} from "@pagewell/schemas";
import { forView, PREVIEW_VIEW_URI, previewBase } from "../internal/preview-view.js";
import { type McpCall, type McpTool, tool, type ViewAnswer } from "../tool.js";

/**
 * What the tools that draw or read the live website need from the page renderer. The server passes it in,
 * so this package does not depend on the renderer. Both read published rows only.
 */
export type McpRender = {
  /** One page drawn with `theme` and published data, as a whole HTML document; throws when it cannot. */
  drawThemePage(deps: Deps, theme: Theme, path: string): Promise<string>;
  /**
   * The live website as plain data in one language (default: the main one): the map without `route`,
   * else that route's data. Checks the actor and the language; throws `not_found` for an unknown route.
   */
  readSiteData(call: McpCall, query: { language?: Locale; route?: string }): Promise<unknown>;
};

const ABOUT_SITE_DATA =
  "Read the live website as plain data, the way a theme's templates see it (no HTML, no CSS). No `route`: a map of every address (`routes`), page (with the kinds of its sections), the newest 10 posts (`postCount` says how many there are; the newest 50 have a route, read older ones with get_post), categories, tags, lists (name, type, number of entries), menus, site texts, the brand (logo, colours, fonts) and Pagewell's fixed words (`words`; a live page adds the theme's own from its words.json, see get_theme) and each plugin's words (`appWords.<plugin>.<key>`, in this language). With `route`: that address's whole data (a page's sections with their lists and photos, a post with `bodyHtml`, a category with its posts). Fields ending in `Html` are made by the site and safe to print as they are; everything else is text. The home page is the route of type `home`: its path is the language's root, like `/en/`. A section shows a list as `list` (its entries in this language); rows of prices, hours, people and the like are lists. `schema: true` answers the JSON Schema of the site data.";

const ABOUT_PREVIEW =
  "A private link to one page of the website drawn with the theme draft and real, published data (it works for one hour, on a phone too). Give the owner the link to look at it. `path`: the page, like /en/ or /en/about/ (default: the home page of the main language). The links on the page stay in the preview, so the owner can click through the site. Nothing visitors see changes; the owner applies the theme in the admin.";

/** The tools that need the page renderer: `get_site_data` and `preview_theme` (with its chat view). */
export function renderTools(render: McpRender): McpTool[] {
  return [
    tool({
      name: "get_site_data",
      readOnly: true,
      description: ABOUT_SITE_DATA,
      input: McpGetSiteDataInputSchema,
      handler: async ({ language, route, schema }, call) => {
        if (!schema) return render.readSiteData(call, { language, route });
        // The schema is not secret, but it is answered to editors only, like the data it describes.
        requirePermission(call.actor, "pages:edit");
        return toJsonSchema(SiteDataSchema);
      },
    }),
    tool({
      name: "preview_theme",
      readOnly: true,
      description: ABOUT_PREVIEW,
      input: McpPreviewThemeInputSchema,
      ui: PREVIEW_VIEW_URI,
      handler: async ({ path = "/" }, { deps, actor }): Promise<ViewAnswer> => {
        const { token, expiresAt, theme } = await themePreviewToken(
          deps,
          actor,
          deps.config.authSecret,
          path,
        );
        const previewUrl = `${previewBase(deps.config.adminOrigin)}${token}`;
        // AI apps that show views draw the page in the chat too; the others show the link only. A page the
        // theme cannot draw: the link still comes back (it shows the reason).
        const html = await render.drawThemePage(deps, theme, path).then(forView, () => undefined);
        return { forModel: { previewUrl, expiresAt }, forView: { previewUrl, ...(html && { html }) } };
      },
    }),
  ];
}
