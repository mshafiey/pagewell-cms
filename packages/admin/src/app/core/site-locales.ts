import type { Locale, Settings } from "@pagewell/schemas";
import type { Api } from "./api";

/** The site's settings as the admin gets them. `version`: the last change, or `default` when nobody saved any. */
export type SiteSettings = {
  version: string;
  settings: Omit<Settings, "pluginSettings">;
  /** The site's languages, the main one first. */
  locales: Locale[];
};

/** An answer of the settings route, with the languages in the order the screens show them. */
export function withLocales({ version, settings }: Omit<SiteSettings, "locales">): SiteSettings {
  const others = settings.locales.filter((l) => l !== settings.defaultLocale);
  return { version, settings, locales: [settings.defaultLocale, ...others] };
}

export const readSettings = async (api: Api): Promise<SiteSettings> =>
  withLocales(await api.get<Omit<SiteSettings, "locales">>("settings"));

/** The site's languages, the main one first. */
export const readLocales = async (api: Api): Promise<Locale[]> => (await readSettings(api)).locales;
