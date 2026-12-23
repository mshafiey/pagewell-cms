import type { BusinessOffer, BusinessPlace, BusinessProfile, BusinessText, Locale } from "@pagewell/schemas";
import type { Part } from "./business-parts";

// Edit form: one textarea per part. Lists are one item per line; offers and places use " | " between fields,
// and a place's hours use ";" between lines (hours are stored with line breaks).
const split = (line: string) => line.split("|").map((s) => s.trim());
const lines = (value: string) =>
  value
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

export function toFormValue(text: BusinessText | undefined, part: Part): string {
  const value = text?.[part.key];
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  if (part.kind === "offers") {
    return (value as BusinessOffer[])
      .map((o) => [o.name, o.price ?? "", o.note ?? ""].join(" | "))
      .join("\n");
  }
  if (part.kind === "places") {
    const hours = (p: BusinessPlace) => (p.hours ?? "").replace(/\n/g, "; ");
    return (value as BusinessPlace[]).map((p) => [p.name, p.address ?? "", hours(p)].join(" | ")).join("\n");
  }
  return (value as string[]).join("\n");
}

const optional = (s: string | undefined) => (s ? s : undefined);

export function fromFormValue(part: Part, value: string): BusinessText[Part["key"]] {
  if (part.kind === "text") return value.trim() || undefined;
  if (part.kind === "list") return lines(value);
  if (part.kind === "offers") {
    return lines(value).map((l) => {
      const [name = "", price, note] = split(l);
      return { name, price: optional(price), note: optional(note) };
    });
  }
  return lines(value).map((l) => {
    const [name = "", address, hours] = split(l);
    return {
      name,
      address: optional(address),
      hours: optional(
        hours
          ?.split(";")
          .map((h) => h.trim())
          .join("\n"),
      ),
    };
  });
}

/** The live profile with one part of one language replaced (empty values removed). */
export function withPart(p: BusinessProfile, locale: Locale, part: Part, value: string): BusinessProfile {
  const old = p.texts.find((t) => t.locale === locale) ?? { locale };
  const next: BusinessText = { ...old, [part.key]: fromFormValue(part, value) };
  const v = next[part.key];
  if (v === undefined || (Array.isArray(v) && v.length === 0)) delete next[part.key];
  const texts = p.texts.some((t) => t.locale === locale)
    ? p.texts.map((t) => (t.locale === locale ? next : t))
    : [...p.texts, next];
  return { ...p, texts };
}
