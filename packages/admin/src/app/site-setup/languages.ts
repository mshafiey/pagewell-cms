import { LOCALES } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";

/** Every language a site can have. */
export const ALL_LOCALES = Object.keys(LOCALES) as Locale[];

/** The languages with one turned on (last) or off. The list keeps the main language first; the last one stays on. */
export function withLanguage(chosen: readonly Locale[], locale: Locale, on: boolean): Locale[] {
  const others = chosen.filter((l) => l !== locale);
  if (on) return [...others, locale];
  return others.length > 0 ? others : [...chosen];
}

/** The same languages with this one as the main one. */
export const withMain = (chosen: readonly Locale[], main: Locale): Locale[] => [
  main,
  ...chosen.filter((l) => l !== main),
];
