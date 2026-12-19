export type Dir = "ltr" | "rtl";
export type DigitStyle = "latin" | "persian";

export interface LocaleInfo {
  /** English name, for the admin UI. */
  name: string;
  /** Name in the language itself, for language switchers. */
  nativeName: string;
  /** The shortest form, for a switcher without room for the name. */
  shortName: string;
  dir: Dir;
  /** BCP 47 tag passed to `Intl`, including the calendar (`-u-ca-…`). */
  intlTag: string;
  /** Digits that `normalizeText` produces by default for this locale. */
  digits: DigitStyle;
  /** First choice of font family; themes add their own fallbacks. */
  fontHint: string;
  /** Written with Latin letters: a code font and letter spacing only fit those. */
  latin: boolean;
  /** Opening and closing quote mark around quoted words. */
  quotes: readonly [string, string];
  /** Letters a web address writes in another way than without their accent (ü → ue). */
  slugLetters?: Readonly<Record<string, string>>;
  /** Open Graph's name for the language and country (`og:locale`). */
  og: string;
}

// Must list the same codes as `LocaleSchema` in @pagewell/schemas (a test there checks it).
// Adding a language = one entry here + tests.
export const LOCALES = {
  en: {
    name: "English",
    nativeName: "English",
    shortName: "EN",
    dir: "ltr",
    intlTag: "en-US",
    digits: "latin",
    fontHint: "system-ui",
    latin: true,
    quotes: ["“", "”"],
    og: "en_US",
  },
  fa: {
    name: "Persian",
    nativeName: "فارسی",
    shortName: "فا",
    dir: "rtl",
    intlTag: "fa-IR-u-ca-persian", // Jalali dates; number formatting ignores the calendar
    digits: "persian",
    fontHint: "Vazirmatn",
    latin: false,
    quotes: ["«", "»"],
    og: "fa_IR",
  },
  de: {
    name: "German",
    nativeName: "Deutsch",
    shortName: "DE",
    dir: "ltr",
    intlTag: "de-DE",
    digits: "latin",
    fontHint: "system-ui",
    latin: true,
    quotes: ["„", "“"],
    slugLetters: { ä: "ae", ö: "oe", ü: "ue", ß: "ss" },
    og: "de_DE",
  },
} as const satisfies Record<string, LocaleInfo>;

export type Locale = keyof typeof LOCALES;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.hasOwn(LOCALES, value);
}

export function dirOf(locale: Locale): Dir {
  return LOCALES[locale].dir;
}

/** The text in that language's own quote marks. */
export function quote(text: string, locale: Locale): string {
  const [open, close] = LOCALES[locale].quotes;
  return `${open}${text}${close}`;
}
