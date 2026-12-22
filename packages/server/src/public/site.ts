import {
  buildSiteView,
  findLiveTheme,
  liveSiteRows,
  loadStoredSettings,
  type SiteRows,
} from "@pagewell/core/public";
import type { Locale, Settings } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import type { DrawSite } from "./draw.js";

type C = Context<PublicEnv>;

/** The shared part of a page plus what its sections read later: the site, its rows and the live theme. */
export type LiveSite = DrawSite & { rows: SiteRows; localeOk: boolean };

/** The settings straight from the database: a page must match the site version it is cached under. */
export const settingsOf = (c: C) => loadStoredSettings(c.get("deps"));

/**
 * The site as visitors see it in `locale` (published rows only), with the photos the page shows.
 * `known`: the settings this request already read (saves the query).
 */
export async function loadSite(
  c: C,
  locale: Locale | undefined,
  extraMedia: readonly string[] = [],
  known?: Settings,
) {
  const deps = c.get("deps");
  const [settings, themeRow] = await Promise.all([
    known ?? settingsOf(c).then((s) => s.settings),
    findLiveTheme(deps),
  ]);
  const rows = liveSiteRows(deps, settings);
  const { captcha, config } = c.env.platform;
  const { site, localeOk } = await buildSiteView(deps, locale, rows, {
    origin: c.get("siteOrigin"),
    extraMedia,
    ...(captcha.siteKey && { captchaSiteKey: captcha.siteKey }),
    ...(!captcha.siteKey && config.env === "local" && { captchaOff: true }),
  });
  const theme = themeRow && { files: themeRow.files, updatedAt: themeRow.updatedAt };
  return { site, theme, rows, localeOk } satisfies LiveSite;
}
