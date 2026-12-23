import { slugify } from "@pagewell/i18n";
import type { Locale, TermTranslation } from "@pagewell/schemas";
import { LocaleSchema, TermTranslationSchema } from "@pagewell/schemas";
import { mainLocale } from "../../shared/site-languages";

export type TermDraft = Record<Locale, { name: string; slug: string }>;

export const emptyDraft = (): TermDraft =>
  Object.fromEntries(LocaleSchema.options.map((l) => [l, { name: "", slug: "" }])) as TermDraft;

export const toDraft = (translations: TermTranslation[]): TermDraft => {
  const d = emptyDraft();
  for (const t of translations) d[t.locale] = { name: t.name, slug: t.slug };
  return d;
};

/** The name is required in the site's main language only; another language is sent when it has a name (22.11). */
export function draftToTranslations(d: TermDraft): {
  value: TermTranslation[];
  errors: Record<string, string>;
} {
  const value: TermTranslation[] = [];
  const errors: Record<string, string> = {};
  for (const locale of LocaleSchema.options) {
    const { name, slug } = d[locale];
    // No name: only the main language must have one. Another language is left out (also one the site stopped using).
    if (!name.trim() && locale !== mainLocale()) continue;
    if (!name.trim()) {
      errors[`${locale}.name`] = "Give it a name.";
      continue;
    }
    // An empty web address is made from the name, in the name's own script (22.10).
    const address = slug.trim() || slugify(name, locale);
    const r = TermTranslationSchema.safeParse({ locale, name: name.trim(), slug: address });
    if (r.success) value.push(r.data);
    else for (const i of r.error.issues) errors[`${locale}.${String(i.path[0])}`] = i.message;
  }
  return { value, errors };
}

/**
 * The web address after the name changed. It follows the name only while it is new and the owner has not
 * typed their own: a saved address never changes by itself, because links to it would break.
 */
export function addressAfterRename(
  saved: string,
  cur: { name: string; slug: string },
  name: string,
  locale: TermTranslation["locale"],
): string {
  const follows = !saved && cur.slug === slugify(cur.name, locale);
  return follows ? slugify(name, locale) : cur.slug;
}
