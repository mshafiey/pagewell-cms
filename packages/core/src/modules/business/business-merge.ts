import type { BusinessDocument, BusinessProfile, BusinessText } from "@pagewell/schemas";

/**
 * Lays a part of a profile over a whole one (an AI draft may send only what changed).
 * Per language, the fields sent replace the old ones; documents with the same title are replaced, new ones added.
 * Nothing is removed: removing is a person's edit. The caller checks the caps again on the result.
 */
export function mergeProfile(base: BusinessProfile, part: BusinessProfile): BusinessProfile {
  const texts = new Map<string, BusinessText>(base.texts.map((t) => [t.locale, t]));
  for (const text of part.texts) {
    // An explicit `undefined` must not wipe the old value.
    const sent = Object.fromEntries(Object.entries(text).filter(([, v]) => v !== undefined));
    texts.set(text.locale, { ...texts.get(text.locale), ...sent } as BusinessText);
  }
  const documents = new Map<string, BusinessDocument>(base.documents.map((d) => [d.title, d]));
  for (const doc of part.documents) documents.set(doc.title, doc);
  return { texts: [...texts.values()], documents: [...documents.values()] };
}

/** Lists of `part` that are shorter than in `base`, e.g. `{ path: "en.goals", from: 3, to: 1 }`. */
export function shorterLists(base: BusinessProfile, part: BusinessProfile) {
  const out: { path: string; from: number; to: number }[] = [];
  for (const text of part.texts) {
    const old = base.texts.find((t) => t.locale === text.locale);
    for (const [key, value] of Object.entries(text)) {
      const before = old?.[key as keyof BusinessText];
      if (Array.isArray(value) && Array.isArray(before) && value.length < before.length) {
        out.push({ path: `${text.locale}.${key}`, from: before.length, to: value.length });
      }
    }
  }
  return out;
}
