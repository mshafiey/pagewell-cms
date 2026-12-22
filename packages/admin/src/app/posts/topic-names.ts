import type { Category, Locale, Post, TermTranslation } from "@pagewell/schemas";

/** The category and the tags of a post. */
export type Topics = Pick<Post, "categoryId" | "tagIds">;

/** Puts a tag in or takes it out; the others stay. */
export const withTag = (topics: Topics, id: string, on: boolean): Topics => ({
  ...topics,
  tagIds: [...topics.tagIds.filter((t) => t !== id), ...(on ? [id] : [])],
});

/** The most tags a post holds (`CreatePostInputSchema`). */
export const TAGS_MAX = 20;

/** A category's or tag's name in `locale`, else in its first language. */
export const termName = (term: { translations: TermTranslation[] }, locale: Locale): string =>
  (term.translations.find((t) => t.locale === locale) ?? term.translations[0])?.name ?? "";

/** Every category with the ones above it in its name, like "Trips / Asia", in that order. */
export function categoryChoices(categories: readonly Category[], locale: Locale) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const path = (category: Category): string => {
    const parent = category.parentId === null ? undefined : byId.get(category.parentId);
    return `${parent ? `${path(parent)} / ` : ""}${termName(category, locale)}`;
  };
  return categories
    .map((c) => ({ id: c.id, name: path(c) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}
