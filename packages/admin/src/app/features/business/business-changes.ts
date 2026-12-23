import type { BusinessProfile, Locale } from "@pagewell/schemas";
import { PARTS, partLines, textFor } from "./business-parts";

export interface Change {
  label: string;
  kind: "new" | "changed";
  before: string[];
  after: string[];
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** The list of changes a draft brings (design 2A): new parts, changed parts with the old text, new documents. */
export function draftChanges(live: BusinessProfile, draft: BusinessProfile, locale: Locale): Change[] {
  const changes: Change[] = [];
  const [oldText, newText] = [textFor(live, locale), textFor(draft, locale)];
  for (const part of PARTS) {
    const before = partLines(oldText, part.key);
    const after = partLines(newText, part.key);
    if (after.length === 0 || same(before, after)) continue;
    changes.push({ label: part.label, kind: before.length ? "changed" : "new", before, after });
  }
  const oldDocs = new Map(live.documents.map((d) => [d.title, d.text]));
  for (const doc of draft.documents) {
    if (oldDocs.get(doc.title) === doc.text) continue;
    const kind = oldDocs.has(doc.title) ? "changed" : "new";
    changes.push({
      label: `Document: ${doc.title}`,
      kind,
      before: [],
      after: [`${doc.text.length} characters`],
    });
  }
  return changes;
}
