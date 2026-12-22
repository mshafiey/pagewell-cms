import type { BlockEnvelope, PageTranslation, SiteChange } from "@pagewell/schemas";

// The sections of a page as "Edit my website" changes them. They are stored per language;
// the languages share the ids.

/** "Text image: Our story". */
export function sectionName({ type, data }: BlockEnvelope): string {
  const kind = type.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
  const words = data.heading ?? data.quote;
  return typeof words === "string" && words ? `${kind}: ${words}` : kind;
}

export const sectionsIn = (translations: readonly PageTranslation[], locale: string): BlockEnvelope[] =>
  translations.find((t) => t.locale === locale)?.blocks ?? [];

type Section = { page: string; section: string };

/** Puts section `from` at place `to`; the server counts places by the section before it. */
export function moveChange(page: string, sections: readonly BlockEnvelope[], from: number, to: number) {
  const ids = sections.map((s) => s.id);
  const [section = ""] = ids.splice(from, 1);
  return { op: "move_section", page, section, after: ids[to - 1] ?? null } satisfies SiteChange;
}

/** Hides the section in every language; without a value the field goes, so visitors see it again. */
export const hideChange = (at: Section, hidden: boolean) =>
  ({ op: "set_section", ...at, path: "hidden", ...(hidden && { value: true }) }) satisfies SiteChange;
