import type { BusinessProfile, BusinessText } from "@pagewell/schemas";

// How a business profile reads on the screen: plain lines per part, never markup.

/** One part of the profile, like "Tone of voice" in one language, as lines of plain text. */
export type ProfilePart = { label: string; lines: string[] };
/** The parts in one language; `locale` null holds the documents, which have no language. */
export type ProfileGroup = { locale: string | null; parts: ProfilePart[] };
/** A part of the draft next to the live one. `removed`: only the live profile has it. */
export type DraftPart = ProfilePart & { state: "same" | "new" | "changed" | "removed"; live: string[] };
export type DraftGroup = { locale: string | null; parts: DraftPart[] };

const split = (text: string | undefined): string[] => (text ? text.split("\n") : []);
const joined = (...values: (string | undefined)[]): string => values.filter(Boolean).join(" · ");

/** Every field of the profile words, in the order an owner reads them. A missing one is a type error. */
const PARTS: {
  [K in keyof Omit<BusinessText, "locale">]-?: [label: string, lines: (t: BusinessText) => string[]];
} = {
  about: ["About the business", (t) => split(t.about)],
  offers: ["Offers", (t) => (t.offers ?? []).map((o) => joined(o.name, o.price, o.note))],
  audience: ["Customers", (t) => split(t.audience)],
  places: ["Places", (t) => (t.places ?? []).flatMap((p) => [joined(p.name, p.address), ...split(p.hours)])],
  goals: ["Goals", (t) => t.goals ?? []],
  tone: ["Tone of voice", (t) => t.tone ?? []],
  say: ["Words to use", (t) => t.say ?? []],
  neverSay: ["Words to never use", (t) => t.neverSay ?? []],
  example: ["Example text", (t) => split(t.example)],
  askFirst: ["The AI asks you first about", (t) => split(t.askFirst)],
  rules: ["Standing notes for the AI", (t) => split(t.rules)],
};

/** The filled parts of a profile, by language, then the documents. */
export function profileGroups(profile: BusinessProfile): ProfileGroup[] {
  const groups: ProfileGroup[] = profile.texts.map((text) => ({
    locale: text.locale,
    parts: Object.values(PARTS).map(([label, lines]) => ({ label, lines: lines(text) })),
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
