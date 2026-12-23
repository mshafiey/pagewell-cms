import { LocaleSchema, type Media, MediaAltSchema } from "@pagewell/schemas";
import { mainLocale } from "../../shared/site-languages";

export const LOCALES = LocaleSchema.options;
export type AltDraft = Record<string, string>;

export function altToDraft(alt: Media["alt"]): AltDraft {
  return Object.fromEntries(LOCALES.map((l) => [l, alt.find((a) => a.locale === l)?.alt ?? ""]));
}

/**
 * The description is required in the site's main language only (22.11); the site uses it where another
 * language has none. A text that is too long is flagged in any language.
 */
export function altErrors(draft: AltDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const locale of LOCALES) {
    const alt = (draft[locale] ?? "").trim();
    if (!alt && locale === mainLocale()) errors[locale] = "Describe the photo in a few words.";
    else if (alt && !MediaAltSchema.safeParse({ locale, alt }).success) errors[locale] = "Make it shorter.";
  }
  return errors;
}

export function draftToAlt(draft: AltDraft): Media["alt"] {
  return LOCALES.map((locale) => ({ locale, alt: (draft[locale] ?? "").trim() })).filter((a) => a.alt);
}
