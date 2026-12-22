import type { Locale, UpdateSettingsInput } from "@pagewell/schemas";
import { ApiError } from "../core/api";
import type { SiteSettings } from "../core/site-locales";
import { ALL_LOCALES } from "../site-setup/languages";

type TextKey = "name" | "slogan" | "address" | "phone";
type SiteText = { key: TextKey; label: string; max: number };

export const SITE_TEXTS: readonly SiteText[] = [
  { key: "name", label: "Name", max: 100 },
  { key: "slogan", label: "Slogan: what you do, in one line", max: 160 },
  { key: "address", label: "Address", max: 160 },
  { key: "phone", label: "Phone", max: 40 },
];

/** What the person types: the texts under `<language>.<text>`, and the languages with the main one first. */
export type SiteForm = { locales: Locale[]; texts: Record<string, string> };

export const placeOf = (locale: Locale, key: TextKey) => `${locale}.${key}`;

export function siteForm({ settings, locales }: SiteSettings): SiteForm {
  const texts: Record<string, string> = {};
  for (const { locale, name } of settings.siteName) texts[placeOf(locale, "name")] = name;
  for (const { locale, ...others } of settings.siteTexts ?? []) {
    for (const [key, value] of Object.entries(others)) texts[placeOf(locale, key as TextKey)] = value ?? "";
  }
  return { locales, texts };
}

/** The form with other languages. A new one starts with the name of the main language. */
export function withLocales(form: SiteForm, locales: Locale[]): SiteForm {
  const main = form.texts[placeOf(form.locales[0] as Locale, "name")] ?? "";
  const names = locales
    .filter((l) => !form.texts[placeOf(l, "name")])
    .map((l) => [placeOf(l, "name"), main] as const);
  return { locales, texts: { ...form.texts, ...Object.fromEntries(names) } };
}

const sameList = (a: readonly string[], b: readonly string[]) => a.join() === b.join();
const changedPlaces = (before: SiteForm, form: SiteForm) =>
  Object.keys(form.texts).filter((place) => form.texts[place] !== (before.texts[place] ?? ""));

export const isChanged = (before: SiteForm, form: SiteForm): boolean =>
  !sameList(before.locales, form.locales) || changedPlaces(before, form).length > 0;

/** What this person changed, on top of what the site has now: a change somebody else made meanwhile stays. */
export function onTopOf(now: SiteForm, before: SiteForm, form: SiteForm): SiteForm {
  const mine = changedPlaces(before, form).map((place) => [place, form.texts[place] ?? ""] as const);
  return {
    locales: sameList(before.locales, form.locales) ? now.locales : form.locales,
    texts: { ...now.texts, ...Object.fromEntries(mine) },
  };
}

/** The languages without a name: each one the site has needs it. */
export const missingNames = (form: SiteForm): string[] =>
  form.locales.map((l) => placeOf(l, "name")).filter((place) => !form.texts[place]?.trim());

/** The settings to save. Texts of a language that is off stay stored, so they are back when it is on again. */
export function siteInput({ locales, texts }: SiteForm): UpdateSettingsInput {
  const filled = (locale: Locale, key: TextKey) => texts[placeOf(locale, key)]?.trim();
  const siteName = ALL_LOCALES.flatMap((locale) => {
    const name = filled(locale, "name");
    return name ? [{ locale, name }] : [];
  });
  const siteTexts = ALL_LOCALES.flatMap((locale) => {
    const keys = (["slogan", "address", "phone"] as const).filter((key) => filled(locale, key));
    return keys.length ? [{ locale, ...Object.fromEntries(keys.map((k) => [k, filled(locale, k)])) }] : [];
  });
  return { siteName, siteTexts, locales, ...(locales[0] && { defaultLocale: locales[0] }) };
}

/** The first problem of each text the server refused, under its place in the form. */
export function siteProblems(err: unknown, sent: UpdateSettingsInput): Record<string, string> {
  const problems: Record<string, string> = {};
  for (const [path, [message]] of Object.entries(err instanceof ApiError ? err.fields : {})) {
    const [list, index, key] = path.split(".");
    const locale = (list === "siteName" ? sent.siteName : sent.siteTexts)?.[Number(index)]?.locale;
    if (locale && key && message) problems[placeOf(locale, key as TextKey)] ??= message;
  }
  return problems;
}
