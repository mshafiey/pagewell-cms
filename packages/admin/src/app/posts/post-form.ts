import { slugify } from "@pagewell/i18n";
import type { Locale, Post, PostTranslation } from "@pagewell/schemas";

/** One language of the edit form. `slug` stays empty until a person types one: it then follows the title. */
export type PostWords = PostTranslation;

const emptyWords = (locale: Locale): PostWords => ({
  locale,
  title: "",
  slug: "",
  body: { type: "doc", content: [] },
});

/** A form part for each language of the site, then for languages only the post still has. */
export function postWords(post: Post | null, locales: readonly Locale[]): PostWords[] {
  const own = post?.translations ?? [];
  const all = new Set([...locales, ...own.map((t) => t.locale)]);
  return [...all].map((locale) => own.find((t) => t.locale === locale) ?? emptyWords(locale));
}

/** The address a post gets when nobody writes one. */
export const suggestedSlug = (words: PostWords): string => slugify(words.title, words.locale);

/** These texts are one line: a line break somebody typed becomes a space. */
const oneLine = (text: string | undefined) => text?.replace(/\s*\n\s*/g, " ").trim();

const isEmpty = (w: PostWords) =>
  ![w.title, w.slug, w.summary, w.seoTitle, w.seoDescription].some((text) => text?.trim()) &&
  w.body.content.length === 0;

/**
 * The translations to save. A language nobody wrote in is left out. `problem` holds the locale whose
 * words cannot be saved yet: it has no title, or no letter to make an address from.
 */
export function translationsOf(
  words: readonly PostWords[],
  post: Post | null,
): { translations: PostTranslation[]; problem: Locale | null } {
  const saved = new Set(post?.translations.map((t) => t.locale));
  const translations = words
    .filter((w) => saved.has(w.locale) || !isEmpty(w))
    .map((w) => ({
      ...w,
      title: w.title.trim(),
      slug: w.slug.trim() || suggestedSlug(w),
      summary: oneLine(w.summary),
      seoTitle: oneLine(w.seoTitle),
      seoDescription: oneLine(w.seoDescription),
    }));
  const problem = translations.find((t) => !t.title || !t.slug)?.locale ?? null;
  return { translations, problem };
}
