import { type DigitStyle, LOCALES, type Locale } from "./locales.js";

// Arabic yeh (U+064A), alef maksura (U+0649), kaf (U+0643) → Persian yeh (U+06CC), keheh (U+06A9).
const ARABIC_TO_PERSIAN_LETTERS: Record<string, string> = {
  ي: "ی",
  ى: "ی",
  ك: "ک",
};
const ARABIC_LETTERS = new RegExp(`[${Object.keys(ARABIC_TO_PERSIAN_LETTERS).join("")}]`, "g");

const ARABIC_DIGIT_0 = 0x0660; // ٠
const PERSIAN_DIGIT_0 = 0x06f0; // ۰
const ARABIC_DIGITS = /[٠-٩]/g;
const NON_LATIN_DIGITS = /[٠-٩۰-۹]/g;

export interface NormalizeOptions {
  /** Defaults to the locale's digit style. */
  digits?: DigitStyle;
}

/**
 * Canonical form for stored and searched text: NFC, Persian letters instead of
 * Arabic look-alikes, one digit style, trimmed. ZWNJ (U+200C) is kept.
 * `persian` only rewrites Arabic-Indic digits; Latin digits stay (URLs, versions, codes).
 * `latin` rewrites both Arabic-Indic and Persian digits.
 */
export function normalizeText(text: string, locale: Locale, options: NormalizeOptions = {}): string {
  const digits = options.digits ?? LOCALES[locale].digits;
  const letters = text.normalize("NFC").replace(ARABIC_LETTERS, (c) => ARABIC_TO_PERSIAN_LETTERS[c] ?? c);
  return convertDigits(letters, digits).trim();
}

function convertDigits(text: string, style: DigitStyle): string {
  if (style === "persian") {
    return text.replace(ARABIC_DIGITS, (d) => shiftDigit(d, ARABIC_DIGIT_0, PERSIAN_DIGIT_0));
  }
  return text.replace(NON_LATIN_DIGITS, (d) => {
    const zero = d.charCodeAt(0) >= PERSIAN_DIGIT_0 ? PERSIAN_DIGIT_0 : ARABIC_DIGIT_0;
    return shiftDigit(d, zero, 0x30);
  });
}

function shiftDigit(digit: string, fromZero: number, toZero: number): string {
  return String.fromCharCode(digit.charCodeAt(0) - fromZero + toZero);
}

const ARABIC_SCRIPT = /\p{scx=Arabic}/u;

/**
 * The language to treat a text as when nobody said which (a search box): the first language whose letters
 * fit it. Arabic-script text → the first language not written in Latin letters, anything else → the first
 * Latin one. A guess for normalizing, never shown to anyone.
 */
export function localeOfText(text: string): Locale {
  const latin = !ARABIC_SCRIPT.test(text);
  const all = Object.keys(LOCALES) as Locale[];
  return all.find((l) => LOCALES[l].latin === latin) ?? (all[0] as Locale);
}
