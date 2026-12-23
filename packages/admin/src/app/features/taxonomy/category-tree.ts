import type { Category } from "@pagewell/schemas";
import { inSiteLanguage } from "../../shared/site-languages";

export const MAX_DEPTH = 3;

export interface TreeRow {
  category: Category;
  depth: number;
}

/** The name in the site's main language, else in another language. */
export const nameOf = (c: { translations: Category["translations"] }): string =>
  inSiteLanguage(c.translations)?.name ?? "(unnamed)";

/** True when the name in any language has the text: an owner searches in the language they wrote. */
export const nameHas = (c: { translations: Category["translations"] }, q: string): boolean =>
  c.translations.some((t) => t.name.toLowerCase().includes(q.toLowerCase()));

/** Flat list in tree order (parents first, siblings by name) with each row's depth (root = 1). */
export function flattenTree(categories: Category[]): TreeRow[] {
  const byParent = new Map<string | null, Category[]>();
  const ids = new Set(categories.map((c) => c.id));
  for (const c of categories) {
    const key = c.parentId && ids.has(c.parentId) ? c.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const rows: TreeRow[] = [];
  const walk = (parent: string | null, depth: number, seen: Set<string>): void => {
    for (const c of (byParent.get(parent) ?? []).sort((a, b) => nameOf(a).localeCompare(nameOf(b)))) {
      if (seen.has(c.id)) continue;
      rows.push({ category: c, depth });
      walk(c.id, depth + 1, new Set(seen).add(c.id));
    }
  };
  walk(null, 1, new Set());
  return rows;
}

function heightOf(rows: TreeRow[], id: string): number {
  const kids = rows.filter((r) => r.category.parentId === id);
  return 1 + Math.max(0, ...kids.map((k) => heightOf(rows, k.category.id)));
}

/** Parents `id` may move under: not itself, not its subtree, and the result stays within MAX_DEPTH levels. */
export function allowedParents(categories: Category[], id: string | null): TreeRow[] {
  const rows = flattenTree(categories);
  const own = id ? heightOf(rows, id) : 1;
  const banned = new Set<string>();
  if (id) {
    banned.add(id);
    for (const r of rows) if (banned.has(r.category.parentId ?? "")) banned.add(r.category.id);
  }
  return rows.filter((r) => !banned.has(r.category.id) && r.depth + own <= MAX_DEPTH);
}
