import { type Actor, AppError, type Deps, getPost } from "@pagewell/core";
import type { McpPostTranslation, McpPostTranslationUpdate } from "@pagewell/schemas";

export const NEW_LANGUAGE_NEEDS =
  "a new language needs title and slug (a language the post has keeps its old ones when you leave them out)";

type Filled<T> = Omit<T, "translations"> & { translations?: McpPostTranslation[] };

const needsFill = (t: McpPostTranslationUpdate) =>
  (t.body === undefined && t.bodyMarkdown === undefined) || t.title === undefined || t.slug === undefined;

/**
 * A translation sent without a body, title or slug keeps the one the post has in that language. The post
 * is read only when something is left out; `readAt` is then the revision the kept values belong to.
 */
export async function withOldBodies<T extends { translations?: McpPostTranslationUpdate[] }>(
  deps: Deps,
  actor: Actor,
  id: string,
  raw: T,
): Promise<{ raw: Filled<T>; readAt?: string }> {
  if (!raw.translations?.some(needsFill)) return { raw: raw as Filled<T> };
  const old = await getPost(deps, actor, id);
  const translations = raw.translations.map((t): McpPostTranslation => {
    const was = old.translations.find((o) => o.locale === t.locale);
    const title = t.title ?? was?.title;
    const slug = t.slug ?? was?.slug;
    if (title === undefined || slug === undefined) {
      throw new AppError("validation", `${t.locale}: ${NEW_LANGUAGE_NEEDS}`);
    }
    const body = t.body === undefined && t.bodyMarkdown === undefined ? was?.body : t.body;
    return { ...t, title, slug, body };
  });
  return { raw: { ...raw, translations }, readAt: old.updatedAt };
}
