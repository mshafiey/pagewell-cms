import type { Actor } from "../actor.js";

/** The short texts an AI update keeps when it leaves them out of a language it sends. */
const KEPT_FIELDS = ["summary", "seoTitle", "seoDescription"] as const;
type Texts = { locale: string } & { [K in (typeof KEPT_FIELDS)[number]]?: string };

/** A field left out keeps its old value; an empty string clears it (the AI lost summaries by not resending them). */
function keepUnsentFields<T extends Texts>(old: T, sent: T): T {
  const out = { ...sent };
  for (const key of KEPT_FIELDS) {
    if (sent[key] === undefined && old[key] !== undefined) (out as Texts)[key] = old[key];
  }
  return out;
}

/**
 * An AI update names only the languages it changes; every language it did not send stays as it was
 * (the AI lost a whole language by sending one). A person's save replaces the list, as before.
 */
export function keepUnsentLanguages<T extends Texts>(actor: Actor, before: T[], sent: T[]): T[] {
  if (actor.type !== "ai") return sent;
  const replaced = before.map((old) => {
    const next = sent.find((t) => t.locale === old.locale);
    return next ? keepUnsentFields(old, next) : old;
  });
  return [...replaced, ...sent.filter((t) => !before.some((old) => old.locale === t.locale))];
}
