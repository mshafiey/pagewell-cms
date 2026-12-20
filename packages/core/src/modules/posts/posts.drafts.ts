import { slugify } from "@pagewell/i18n";
import {
  PluginPostDraftSchema,
  type PluginPostTranslation,
  type Post,
  type PostTranslation,
  type RichTextDoc,
  type RichTextNode,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { parseOrThrow } from "../../plugins/parse.js";
import { createPost } from "./posts.service.js";

// Post drafts made by plugin code (ADR 0047): a plugin turns its own data (a reader's tip, an
// enquiry) into a core post draft through the same service, rights and checks as the admin and the
// AI. Never a publish: the post starts as a draft and a person makes it live.

/** One paragraph per block of text between blank lines; a single line break stays a line break. */
export function textDoc(text: string): RichTextDoc {
  const paragraph = (block: string): RichTextNode => {
    const lines = block.split("\n").map((l) => l.trim());
    const content = lines.flatMap((line, i): RichTextNode[] => [
      ...(i > 0 ? [{ type: "hardBreak" as const }] : []),
      ...(line ? [{ type: "text" as const, text: line }] : []),
    ]);
    return { type: "paragraph", content };
  };
  const blocks = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return { type: "doc", content: blocks.map(paragraph) };
}

/** A slug from the title, or `post` when the title has no letters a slug keeps. */
const titleSlug = (title: string, locale: PostTranslation["locale"]) => slugify(title, locale) || "post";

function translationOf(t: PluginPostTranslation, suffix: string): PostTranslation {
  const slug = t.slug ?? `${titleSlug(t.title, t.locale).slice(0, 100 - suffix.length)}${suffix}`;
  return {
    locale: t.locale,
    title: t.title,
    slug,
    ...(t.summary && { summary: t.summary }),
    body: t.body ?? textDoc(t.bodyText ?? ""),
  };
}

const isSlugTaken = (e: unknown) => e instanceof AppError && e.code === "conflict" && /slug/.test(e.message);

/**
 * Creates a core post draft from plugin data. The actor needs `posts:create` (the AI has it: drafts
 * only). A slug made from the title that is taken gets a short ending; a slug the plugin gave that is
 * taken is a conflict, as for any post.
 */
export async function createPostDraft(deps: SecretFreeDeps, actor: Actor, input: unknown): Promise<Post> {
  const draft = parseOrThrow(PluginPostDraftSchema, input, "Invalid post draft");
  const { translations, ...rest } = draft;
  const make = (suffix: string) =>
    createPost(deps, actor, { ...rest, translations: translations.map((t) => translationOf(t, suffix)) });
  try {
    return await make("");
  } catch (e) {
    if (!isSlugTaken(e) || translations.every((t) => t.slug)) throw e;
    return make(`-${deps.ids.newId().slice(-6).toLowerCase()}`);
  }
}
