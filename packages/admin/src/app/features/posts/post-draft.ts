import { slugify } from "@pagewell/i18n";
import type { CreatePostInput, Locale, Post, PostTranslation } from "@pagewell/schemas";
import { CreatePostInputSchema, LocaleSchema } from "@pagewell/schemas";
import { perLanguage } from "../../shared/site-languages";
import { EMPTY_DOC } from "./sanitize-doc";

export type DraftTranslations = Record<Locale, PostTranslation>;

/** Side-panel fields shared by every language. */
export type PostMeta = Pick<Post, "categoryId" | "tagIds" | "coverMediaId" | "featured">;

export const metaOf = (post?: Post | null): PostMeta => ({
  categoryId: post?.categoryId ?? null,
  tagIds: post?.tagIds ?? [],
  coverMediaId: post?.coverMediaId ?? null,
  featured: post?.featured ?? false,
});

const LOCALES: readonly Locale[] = LocaleSchema.options;

function blank(locale: Locale): PostTranslation {
  return { locale, title: "", slug: "", summary: "", body: EMPTY_DOC, seoTitle: "", seoDescription: "" };
}

/** Form state always has every language; `toInput` drops the ones left empty. */
export function newDraft(existing: PostTranslation[] = []): DraftTranslations {
  const draft = perLanguage(blank);
  for (const t of existing) draft[t.locale] = { ...blank(t.locale), ...t };
  return draft;
}

/** Web address from the title when the user left it empty, in the title's own script (ADR 0013, 22.10). */
function slugFor(t: PostTranslation): string {
  return t.slug || slugify(t.title, t.locale);
}

/** Returns the API input, or null when nothing valid can be sent yet. Zod from `@pagewell/schemas` decides. */
export function toInput(draft: DraftTranslations, meta: PostMeta = metaOf()): CreatePostInput | null {
  const translations = LOCALES.map((l) => draft[l])
    .filter((t) => t.title.trim() !== "")
    .map((t) => ({ ...t, slug: slugFor(t) }));
  const parsed = CreatePostInputSchema.safeParse({ ...meta, translations });
  return parsed.success ? parsed.data : null;
}
