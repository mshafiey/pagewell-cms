import { AppError } from "@pagewell/core";
import { docToMarkdown, markdownToDoc } from "@pagewell/render";
import { type McpPostTranslation, type Post, RichTextDocSchema } from "@pagewell/schemas";

// The AI may write and read post bodies as Markdown. Warnings name the language.

const MAX_WARNINGS = 20;

/** At most 20 warnings, then "and N more": each bad link would add one. */
function capped(warnings: string[]): string[] {
  if (warnings.length <= MAX_WARNINGS) return warnings;
  return [...warnings.slice(0, MAX_WARNINGS), `and ${warnings.length - MAX_WARNINGS} more`];
}

/** `bodyMarkdown` → `body` (checked like any rich text). Anything Markdown cannot say is a warning, never an error. */
export function withBodies<T extends { translations?: McpPostTranslation[] }>(input: T) {
  const warnings: string[] = [];
  // No translations (an update of tags only): `translations` stays undefined and the service keeps the old ones.
  const translations = input.translations?.map(({ bodyMarkdown, body, ...t }) => {
    if (bodyMarkdown === undefined) {
      if (!body) throw new AppError("validation", `${t.locale}: send body or bodyMarkdown`);
      return { ...t, body };
    }
    const res = markdownToDoc(bodyMarkdown);
    warnings.push(...res.warnings.map((w) => `${t.locale}: ${w}`));
    const parsed = RichTextDocSchema.safeParse(res.doc);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "Invalid text";
      throw new AppError("validation", `${t.locale}: ${message}`, {
        [`translations.${t.locale}.bodyMarkdown`]: [message],
      });
    }
    return { ...t, body: parsed.data };
  });
  return { input: { ...input, translations }, warnings: capped(warnings) };
}

/** A post with each body as `bodyMarkdown`, plus what Markdown could not show. */
export function postAsMarkdown(post: Post) {
  const warnings: string[] = [];
  const translations = post.translations.map(({ body, ...t }) => {
    const res = docToMarkdown(body);
    warnings.push(...res.warnings.map((w) => `${t.locale}: ${w}`));
    return { ...t, bodyMarkdown: res.markdown };
  });
  return warnings.length ? { ...post, translations, warnings: capped(warnings) } : { ...post, translations };
}
