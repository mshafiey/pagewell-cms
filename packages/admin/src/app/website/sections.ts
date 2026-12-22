import type { BlockEnvelope, Locale, PageTranslation, SiteChange } from "@pagewell/schemas";
import { changedKeys, clean, type Data, type DataField } from "../forms/data-fields";
import { SECTION_FIELDS } from "./section-fields.gen";

// The sections of a page as "Edit my website" changes them (ADR 0074). They are stored per language.
// The same section has the same id in each; a section with an id of its own is only in that language.

/** What a person sees as the same in every language: a photo, a number, a switch or a choice. */
const SHARED = new Set<DataField["kind"]>(["photo", "number", "check", "choice"]);

/** The inputs of a section, or null for a section of an app: only its own schema knows its fields. */
export const fieldsOf = (type: string): readonly DataField[] | null => SECTION_FIELDS[type] ?? null;

/** "Text image: Our story". */
export function sectionName({ type, data }: BlockEnvelope): string {
  const kind = type.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  const words = data.heading ?? data.quote;
  return typeof words === "string" && words ? `${kind}: ${words}` : kind;
}

export const sectionsIn = (translations: readonly PageTranslation[], locale: string): BlockEnvelope[] =>
  translations.find((t) => t.locale === locale)?.blocks ?? [];

/** The languages of the page that have every one of these sections: a change of them reaches only those. */
export const languagesWith = (translations: readonly PageTranslation[], ids: string[]): Locale[] =>
  translations.filter((t) => ids.every((id) => t.blocks.some((b) => b.id === id))).map((t) => t.locale);

type Section = { page: string; section: string };

/** Puts section `from` at place `to`; the server counts places by the section before it. */
export function moveChange(page: string, sections: readonly BlockEnvelope[], from: number, to: number) {
  const ids = sections.map((s) => s.id);
  const [section = ""] = ids.splice(from, 1);
  return { op: "move_section", page, section, after: ids[to - 1] ?? null } satisfies SiteChange;
}

/** Hides the section in every language that has it; without a value the field goes, so visitors see it again. */
export const hideChange = (at: Section, hidden: boolean) =>
  ({ op: "set_section", ...at, path: "hidden", ...(hidden && { value: true }) }) satisfies SiteChange;

/**
 * The typed data in this language. A photo, number, switch or choice of the section itself changes in every
 * other language that had the same one; words, and the entries of a list, change in this language only.
 */
export function dataChanges(
  at: Section,
  translations: readonly PageTranslation[],
  locale: string,
  before: Data,
  typed: Data,
): SiteChange[] {
  const changed = changedKeys(before, typed);
  if (changed.length === 0) return [];
  const type = sectionsIn(translations, locale).find((s) => s.id === at.section)?.type ?? "";
  const shared = changed.filter((key) => fieldsOf(type)?.some((f) => f.key === key && SHARED.has(f.kind)));
  return translations.flatMap((t): SiteChange[] => {
    const data = t.blocks.find((b) => b.id === at.section)?.data;
    if (!data) return [];
    const same = shared.filter((key) => data[key] === before[key]);
    const synced = { ...data, ...Object.fromEntries(same.map((key) => [key, typed[key]])) };
    if (t.locale !== locale && same.length === 0) return [];
    const value = clean(t.locale === locale ? typed : synced);
    return [{ op: "set_section", ...at, locale: t.locale, path: "data", value }];
  });
}
