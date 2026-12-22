import type { SiteSetupInput } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { readSettings } from "../core/site-locales";

/** What the form starts with: the name and languages the site has, the name empty while nobody gave one. */
export type SetupStart = Pick<SiteSetupInput, "name" | "locales">;

export async function readSetupStart(api: Api): Promise<SetupStart> {
  const { version, settings, locales } = await readSettings(api);
  const main = settings.siteName.find((n) => n.locale === settings.defaultLocale);
  return { name: version === "default" ? "" : (main?.name ?? ""), locales };
}

/** Sets up the empty site. The server refuses a site that has content. */
export const setUpSite = (api: Api, input: SiteSetupInput) => api.post<void>("site-setup", input);
