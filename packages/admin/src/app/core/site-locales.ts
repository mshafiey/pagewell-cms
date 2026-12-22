import type { Locale } from "@pagewell/schemas";
import type { Api } from "./api";

/** The site's languages, the main one first. */
export async function readLocales(api: Api): Promise<Locale[]> {
  const { settings } = await api.get<{ settings: { locales: Locale[]; defaultLocale: Locale } }>("settings");
  return [settings.defaultLocale, ...settings.locales.filter((l) => l !== settings.defaultLocale)];
}
