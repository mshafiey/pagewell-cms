import { slugify } from "@pagewell/i18n";
import type { Locale, Post, PostTranslation } from "@pagewell/schemas";
import type { Topics } from "./topic-names";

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

/** Everything the edit form holds. A change makes a new object, so two of them can be compared with `===`. */
export type PostForm = { words: PostWords[]; cover: string | null; topics: Topics };

/** The form as the post was saved; empty for a new post. */
export const postForm = (post: Post | null, locales: readonly Locale[]): PostForm => ({
  words: postWords(post, locales),
  cover: post?.coverMediaId ?? null,
  topics: { categoryId: post?.categoryId ?? null, tagIds: post?.tagIds ?? [] },
});

/** The words with a change in one language. */
export const withWords = (
  words: readonly PostWords[],
  index: number,
  part: Partial<PostWords>,
): PostWords[] => words.map((w, i) => (i === index ? { ...w, ...part } : w));

/** The words with the text of `typed` in each language that has one there. */
export const withBodies = (words: readonly PostWords[], typed: readonly PostWords[]): PostWords[] =>
  words.map((w) => ({ ...w, body: typed.find((t) => t.locale === w.locale)?.body ?? w.body }));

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
