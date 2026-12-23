import type { Category, Tag, TermTranslation } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type Kind = "category" | "tag";
export type Term = Category | Tag;
/** What is sent for one: a category also says which category it is under. */
export type TermInput = { translations: TermTranslation[]; parentId?: string | null };

const PATHS: Record<Kind, string> = { category: "categories", tag: "tags" };

export const listCategories = (api: Api) => api.get<Category[]>(PATHS.category);
export const listTags = (api: Api) => api.get<Tag[]>(PATHS.tag);

const sameTerm = (a: Term, b: Term) =>
  JSON.stringify([a.translations, "parentId" in a && a.parentId]) ===
  JSON.stringify([b.translations, "parentId" in b && b.parentId]);

/**
 * Makes a new one, or changes the one the person saw (`seen`). Changed by somebody else since then: saves
 * nothing and gives back their version. Null = saved.
 */
export async function saveTerm(
  api: Api,
  kind: Kind,
  seen: Term | null,
  input: TermInput,
): Promise<Term | null> {
  if (!seen) {
    await api.post(PATHS[kind], input);
    return null;
  }
  const now = (await api.get<Term[]>(PATHS[kind])).find((term) => term.id === seen.id);
  if (now && !sameTerm(now, seen)) return now;
  await api.put(`${PATHS[kind]}/${encodeURIComponent(seen.id)}`, input);
  return null;
}

export const deleteTerm = (api: Api, kind: Kind, id: string) =>
  api.delete<void>(`${PATHS[kind]}/${encodeURIComponent(id)}`);

/** The categories this one can go under: not itself, and none of the ones under it. */
export function possibleParents(categories: readonly Category[], id: string | null): Category[] {
  const inside = new Set(id ? [id] : []);
  for (let size = -1; size !== inside.size; ) {
    size = inside.size;
    for (const c of categories) if (c.parentId && inside.has(c.parentId)) inside.add(c.id);
  }
  return categories.filter((c) => !inside.has(c.id));
}
