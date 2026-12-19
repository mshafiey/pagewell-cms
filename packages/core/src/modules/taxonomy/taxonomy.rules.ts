import { normalizeText } from "@pagewell/i18n";
import type { TermTranslation } from "@pagewell/schemas";

export const MAX_CATEGORY_DEPTH = 3;

export type CategoryNode = { id: string; parentId: string | null };

/** Levels from the root down to `id` (a root is 1). Stops at a missing parent or a cycle. */
function depthOf(byId: Map<string, CategoryNode>, id: string | null): number {
  let depth = 0;
  const seen = new Set<string>();
  for (let cur = id; cur && !seen.has(cur); cur = byId.get(cur)?.parentId ?? null) {
    seen.add(cur);
    depth++;
  }
  return depth;
}

/** Levels in the subtree under `id`, counting `id` itself (a leaf is 1). */
function heightOf(nodes: CategoryNode[], id: string): number {
  const children = nodes.filter((n) => n.parentId === id && n.id !== id);
  return 1 + Math.max(0, ...children.map((c) => heightOf(nodes, c.id)));
}

/**
 * Checks that `id` may sit under `parentId` (`id` is `null` for a new category).
 * Returns a message when it may not: unknown parent, own subtree (cycle), or deeper than 3 levels.
 */
export function checkParent(
  nodes: CategoryNode[],
  id: string | null,
  parentId: string | null,
): string | null {
  if (parentId === null) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (!byId.has(parentId)) return "Parent category not found";
  if (id !== null) {
    for (let cur: string | null = parentId, hops = 0; cur && hops <= nodes.length; hops++) {
      if (cur === id) return "A category cannot be moved under itself";
      cur = byId.get(cur)?.parentId ?? null;
    }
  }
  const total = depthOf(byId, parentId) + (id === null ? 1 : heightOf(nodes, id));
  return total > MAX_CATEGORY_DEPTH ? `Categories can be at most ${MAX_CATEGORY_DEPTH} levels deep` : null;
}

/** Names and descriptions are normalized like post titles. Slugs stay as given (the schema checks them). */
export const normalizeTerms = (translations: TermTranslation[]): TermTranslation[] =>
  translations.map((t) => ({
    ...t,
    name: normalizeText(t.name, t.locale),
    description: t.description === undefined ? undefined : normalizeText(t.description, t.locale),
  }));
