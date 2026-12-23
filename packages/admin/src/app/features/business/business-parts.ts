import type { BusinessOffer, BusinessPlace, BusinessProfile, BusinessText, Locale } from "@pagewell/schemas";

export type PartKey = Exclude<keyof BusinessText, "locale">;
export type PartKind = "text" | "list" | "offers" | "places";

export interface Part {
  key: PartKey;
  label: string;
  kind: PartKind;
  /** Short help shown in the edit form. */
  hint: string;
}

/** The profile cards, in screen order (design `View`). Words for owners, no AI jargon. */
export const PARTS: Part[] = [
  { key: "about", label: "About", kind: "text", hint: "Two or three sentences about your business." },
  {
    key: "offers",
    label: "What you offer",
    kind: "offers",
    hint: "One per line: name | price | note (the | sign separates them)",
  },
  { key: "audience", label: "Who comes", kind: "text", hint: "Who your customers or readers are." },
  {
    key: "places",
    label: "Places and hours",
    kind: "places",
    hint: "One per line: name | address | hours, with ; between hour lines",
  },
  { key: "goals", label: "Goals", kind: "list", hint: "One goal per line." },
  { key: "tone", label: "How you sound", kind: "list", hint: "A few words, one per line: warm, short …" },
  { key: "say", label: "Say", kind: "list", hint: "Words and phrases you like, one per line." },
  { key: "neverSay", label: "Never say", kind: "list", hint: "Words and claims to avoid, one per line." },
  { key: "example", label: "Example", kind: "text", hint: "A short text that sounds just like you." },
  { key: "askFirst", label: "Always ask me first", kind: "text", hint: "Topics your AI must ask you about." },
  {
    key: "rules",
    label: "Notes for your AI",
    kind: "text",
    hint: "Standing wishes, like the languages to write in.",
  },
];

export const textFor = (p: BusinessProfile | null, locale: Locale): BusinessText | undefined =>
  p?.texts.find((t) => t.locale === locale);

const offerLine = (o: BusinessOffer) => [o.name, o.price, o.note].filter(Boolean).join(" · ");
const placeLine = (p: BusinessPlace) =>
  [p.name, p.address, p.hours?.replace(/\n/g, " · ")].filter(Boolean).join(" · ");

/** A part as display lines (empty = not filled). */
export function partLines(text: BusinessText | undefined, key: PartKey): string[] {
  const value = text?.[key];
  if (value === undefined || value === "") return [];
  if (typeof value === "string") return [value];
  if (key === "offers") return (value as BusinessOffer[]).map(offerLine);
  if (key === "places") return (value as BusinessPlace[]).map(placeLine);
  return value as string[];
}

/** True when nothing is filled in any language and there are no documents. */
export const isEmptyProfile = (p: BusinessProfile): boolean =>
  p.documents.length === 0 &&
  p.texts.every((t) => PARTS.every((part) => partLines(t, part.key).length === 0));
