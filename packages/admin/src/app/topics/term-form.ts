import { slugify } from "@pagewell/i18n";
import type { Locale, TermTranslation } from "@pagewell/schemas";
import { ApiError } from "../core/api";

/** What a person types for a category or tag, under `<language>.<field>`. */
export type TermForm = Record<string, string>;
type Field = "name" | "slug" | "description";
export const FIELDS: readonly Field[] = ["name", "slug", "description"];

export const placeOf = (locale: Locale, field: Field) => `${locale}.${field}`;

export function termForm(translations: readonly TermTranslation[]): TermForm {
  const form: TermForm = {};
  for (const t of translations) {
    for (const field of FIELDS) if (t[field]) form[placeOf(t.locale, field)] = t[field];
  }
  return form;
}

export const isChanged = (before: TermForm, form: TermForm): boolean =>
  Object.keys({ ...before, ...form }).some((place) => (before[place] ?? "") !== (form[place] ?? ""));

/** The language only counts when it has a name; without its own address it gets one from the name. */
function termIn(form: TermForm, locale: Locale): TermTranslation | null {
  const text = (field: Field) => (form[placeOf(locale, field)] ?? "").trim();
  if (!text("name")) return null;
  return {
    locale,
    name: text("name"),
    slug: text("slug") || slugify(text("name"), locale),
    ...(text("description") && { description: text("description") }),
  };
}

/** What is sent. Words in a language the site does not use now (`others`) stay as they are. */
export const termInput = (
  form: TermForm,
  locales: readonly Locale[],
  others: readonly TermTranslation[] = [],
): TermTranslation[] => [
  ...locales.flatMap((l) => termIn(form, l) ?? []),
  ...others.filter((t) => !locales.includes(t.locale)),
];

/**
 * What to correct before it can be sent: the main language needs a name, and so does a language with other
 * words. A name of only signs gives no address, and for a tag no field shows that.
 */
export function missingIn(form: TermForm, locales: readonly Locale[]): TermForm {
  const problems: TermForm = {};
  for (const [i, locale] of locales.entries()) {
    const term = termIn(form, locale);
    const needed = i === 0 || FIELDS.some((field) => form[placeOf(locale, field)]?.trim());
    if (!term && needed) problems[placeOf(locale, "name")] = "Give it a name.";
    if (term && !term.slug) problems[placeOf(locale, "name")] = "Use letters or numbers in the name.";
  }
  return problems;
}

/** The first problem the server found in each field, under its place in the form. */
export function refusedIn(err: unknown, sent: readonly TermTranslation[]): TermForm {
  const problems: TermForm = {};
  for (const [path, [message]] of Object.entries(err instanceof ApiError ? err.fields : {})) {
    const [list, index, field] = path.split(".");
    const locale = list === "translations" ? sent[Number(index)]?.locale : undefined;
    if (locale && message) problems[placeOf(locale, field as Field)] ??= message;
  }
  return problems;
}
