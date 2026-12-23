import { effect, signal, untracked, type WritableSignal } from "@angular/core";
import { dirOf, LOCALES } from "@pagewell/i18n";
import type { Locale, Settings } from "@pagewell/schemas";

// Not from the schemas: this file is part of the first screen, which must not load their library.
const ALL = Object.keys(LOCALES) as Locale[];

/**
 * The site's languages, main one first (22.11). The settings store fills it; until then it is every
 * language Pagewell knows. No screen may name a language itself: ask here.
 */
export const siteLocales = signal<readonly Locale[]>(ALL);

/** Every language Pagewell knows: its own name ("فارسی") and its English name ("Persian"). From `@pagewell/i18n`. */
export const LANGUAGES: readonly { id: Locale; label: string; name: string }[] = ALL.map((id) => ({
  id,
  label: LOCALES[id].nativeName,
  name: LOCALES[id].name,
}));

/** A language's own name, for buttons and tabs. */
export const languageLabel = (locale: Locale): string => LOCALES[locale].nativeName;

/** Its shortest form ("EN"), for a switcher with little room. */
export const languageShort = (locale: Locale): string => LOCALES[locale].shortName;

/** "rtl" or "ltr" for text in that language. */
export const directionOf = (locale: Locale): "rtl" | "ltr" => dirOf(locale);

/** One value per language Pagewell knows (an empty draft, a label …). */
export function perLanguage<T>(make: (locale: Locale) => T): Record<Locale, T> {
  return Object.fromEntries(ALL.map((l) => [l, make(l)])) as Record<Locale, T>;
}

export function useSiteLanguages(s: Pick<Settings, "locales" | "defaultLocale">): void {
  siteLocales.set([s.defaultLocale, ...s.locales.filter((l) => l !== s.defaultLocale)]);
}

export const mainLocale = (): Locale => siteLocales()[0] ?? "en";

/** The entry in the site's main language, else in the next language that has one. */
export function inSiteLanguage<T extends { locale: Locale }>(list: readonly T[]): T | undefined {
  for (const l of siteLocales()) {
    const hit = list.find((t) => t.locale === l);
    if (hit) return hit;
  }
  return list[0];
}

/** The language an editor opens on: the first site language that has a title, main language first. */
export function openingLocale(translations: readonly { locale: Locale; title: string }[]): Locale {
  const titled = translations.filter((t) => t.title.trim() && siteLocales().includes(t.locale));
  return inSiteLanguage(titled)?.locale ?? mainLocale();
}

/**
 * Keeps a screen's language on the site's main one until the owner picks another: also when the settings
 * arrive after the screen opened, or the picked language left the site. Call it in a constructor.
 * `settled` (an editor: the entry is loaded, or something is typed) ends the following for good reasons.
 */
export function followMainLanguage<T extends string>(
  locale: WritableSignal<T>,
  settled?: () => boolean,
): void {
  let auto: string = untracked(locale);
  effect(() => {
    const main = mainLocale();
    const langs: readonly string[] = siteLocales();
    const now = untracked(locale);
    if (now !== auto && langs.includes(now)) return; // the owner's own pick, still a site language
    if (untracked(() => settled?.())) return;
    auto = main;
    locale.set(main as T);
  });
}
