import type { BusinessProfile } from "@pagewell/schemas";
import { asList, type Data, type DataField } from "../forms/data-fields";
import { TEXT_FIELDS } from "./profile-form";

// How a business profile reads on the screen: plain lines per part, never markup.

/** One part of the profile, like "Tone of voice" in one language, as lines of plain text. */
export type ProfilePart = { label: string; lines: string[] };
/** The parts in one language; `locale` null holds the documents, which have no language. */
export type ProfileGroup = { locale: string | null; parts: ProfilePart[] };
/** A part of the draft next to the live one. `removed`: only the live profile has it. */
export type DraftPart = ProfilePart & { state: "same" | "new" | "changed" | "removed"; live: string[] };
export type DraftGroup = { locale: string | null; parts: DraftPart[] };

const split = (text: unknown): string[] => (typeof text === "string" && text ? text.split("\n") : []);

/** An entry as one line of its short texts, like "Course · 20 €", then its longer ones. */
function entryLines(fields: readonly DataField[], entry: Data): string[] {
  const short = fields.filter((f) => f.kind === "text").map((f) => entry[f.key]);
  const long = fields.filter((f) => f.kind === "area").flatMap((f) => split(entry[f.key]));
  return [short.filter(Boolean).join(" · "), ...long];
}

function linesOf(field: DataField, value: unknown): string[] {
  if (field.kind === "lines") return asList(value);
  if (field.kind !== "entries") return split(value);
  return asList<Data>(value).flatMap((entry) => entryLines(field.fields, entry));
}

/** The filled parts of a profile, by language, then the documents. */
export function profileGroups(profile: BusinessProfile): ProfileGroup[] {
  const groups: ProfileGroup[] = profile.texts.map((text) => ({
    locale: text.locale,
    parts: TEXT_FIELDS.map((f) => ({ label: f.label, lines: linesOf(f, text[f.key]) })),
  }));
  groups.push({
    locale: null,
    parts: profile.documents.map((d) => ({ label: d.title, lines: split(d.text) })),
  });
  return groups
    .map((g) => ({ ...g, parts: g.parts.filter((p) => p.lines.length > 0) }))
    .filter((g) => g.parts.length > 0);
}

function stateOf(draft: string[], live: string[]): DraftPart["state"] {
  if (draft.length === 0) return "removed";
  if (live.length === 0) return "new";
  return draft.join("\n") === live.join("\n") ? "same" : "changed";
}

/** The draft's parts with what is live now, so a person sees every change, also a part that goes away. */
export function draftGroups(draft: BusinessProfile, live: BusinessProfile): DraftGroup[] {
  const now = profileGroups(live);
  const next = profileGroups(draft);
  const locales = [...new Set([...next, ...now].map((g) => g.locale))];
  // The documents (no language) come last.
  locales.sort((a, b) => Number(a === null) - Number(b === null));
  return locales.map((locale) => {
    const partsOf = (groups: ProfileGroup[]) => groups.find((g) => g.locale === locale)?.parts ?? [];
    const labels = new Set([...partsOf(next), ...partsOf(now)].map((p) => p.label));
    const linesOf = (groups: ProfileGroup[], label: string) =>
      partsOf(groups).find((p) => p.label === label)?.lines ?? [];
    return {
      locale,
      parts: [...labels].map((label) => {
        const lines = linesOf(next, label);
        const before = linesOf(now, label);
        return { label, lines, live: before, state: stateOf(lines, before) };
      }),
    };
  });
}
