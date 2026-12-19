import type { Locale, Settings, SiteTextKey } from "@pagewell/schemas";

export type SiteTextValues = Partial<Record<SiteTextKey, string>>;

/**
 * The site texts in one language; a missing one comes from the main language.
 * `undefined` until the owner fills one: then nothing on the site changes by itself, not even the name.
 */
export function siteTextsOf(settings: Settings, locale: Locale): SiteTextValues | undefined {
  const find = <T extends { locale: Locale }>(list: readonly T[] | undefined, l: Locale) =>
    list?.find((t) => t.locale === l);
  const own = find(settings.siteTexts, locale);
  const main = find(settings.siteTexts, settings.defaultLocale);
  const slogan = own?.slogan || main?.slogan || undefined;
  const address = own?.address || main?.address || undefined;
  const phone = own?.phone || main?.phone || undefined;
  if (!slogan && !address && !phone) return undefined;
  const name = find(settings.siteName, locale) ?? find(settings.siteName, settings.defaultLocale);
  return { name: name?.name, slogan, address, phone };
}
