import { LOCALES, type Locale, type LocaleInfo } from "./locales.js";
import { normalizeText } from "./normalize.js";

export const SLUG_MAX_LENGTH = 100;

const LATIN_LETTER = /\p{Script=Latin}/gu;
const MARKS = /\p{M}/gu; // accents, Arabic harakat
const TATWEEL = /ـ/g;
const NOT_SLUG_CHAR = /[^\p{Ll}\p{Lo}\p{Nd}]+/gu;

/**
 * URL slug that passes `SlugSchema`: lowercase letters of any script, digits
 * (Persian and Arabic-Indic become Latin), single hyphens. ZWNJ and punctuation become hyphens.
 * Returns "" when nothing usable is left; the caller decides what to do.
 */
export function slugify(text: string, locale: Locale): string {
  const { slugLetters = {} }: LocaleInfo = LOCALES[locale];
  const plain = normalizeText(text, locale, { digits: "latin" })
    .toLowerCase()
    .replace(LATIN_LETTER, (c) => slugLetters[c] ?? c)
    // Decompose only Latin letters: NFD on Arabic script would split آ into ا + mark.
    .replace(LATIN_LETTER, (c) => c.normalize("NFD"))
    .replace(MARKS, "")
    .replace(TATWEEL, "");
  const slug = plain.replace(NOT_SLUG_CHAR, "-").replace(/^-+|-+$/g, "");
  return truncate(slug);
}

// Zod's max counts UTF-16 code units, so cut by units but never inside a surrogate pair.
function truncate(slug: string): string {
  if (slug.length <= SLUG_MAX_LENGTH) return slug;
  let cut = slug.slice(0, SLUG_MAX_LENGTH);
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return cut.replace(/-+$/, "");
}
