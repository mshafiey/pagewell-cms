import type { PageTranslation, SiteChange } from "@pagewell/schemas";

/** The words of one language the edit screen changes. Sections are changed in the site designer. */
export type PageWords = Pick<PageTranslation, "locale" | "title" | "slug" | "seoDescription">;

export const wordsOf = (t: PageTranslation): PageWords => ({
  locale: t.locale,
  title: t.title,
  slug: t.slug,
  seoDescription: t.seoDescription ?? "",
});

/** One `set_page` change per language with only the fields that differ; none when nothing changed. */
export function pageChanges(page: string, before: PageWords[], after: PageWords[]): SiteChange[] {
  const changes: SiteChange[] = [];
  for (const next of after) {
    const old = before.find((b) => b.locale === next.locale);
    const fields: Partial<Omit<PageWords, "locale">> = {};
    if (next.title !== old?.title) fields.title = next.title.trim();
    if (next.slug !== old?.slug) fields.slug = next.slug.trim();
    if ((next.seoDescription ?? "") !== (old?.seoDescription ?? "")) {
      fields.seoDescription = next.seoDescription?.trim() ?? "";
    }
    if (Object.keys(fields).length > 0) changes.push({ op: "set_page", page, locale: next.locale, fields });
  }
  return changes;
}
