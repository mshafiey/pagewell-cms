/**
 * A locale's name in the admin's own language (the page's `lang`), like "Persian" for `fa`: the
 * code itself when the browser has no name for it.
 */
export function localeName(locale: string, uiLang = document.documentElement.lang): string {
  try {
    return new Intl.DisplayNames([uiLang], { type: "language" }).of(locale) ?? locale;
  } catch {
    return locale;
  }
}
