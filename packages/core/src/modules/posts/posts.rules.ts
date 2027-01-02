import { normalizeText } from "@pagewell/i18n";
import type {
  ContentStatus,
  CreatePostInput,
  Post,
  PostTranslation,
  RichTextDoc,
  RichTextNode,
  UpdatePostInput,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import { keepUnsentLanguages } from "../keep-languages.js";

const TRANSITIONS: Record<ContentStatus, readonly ContentStatus[]> = {
  draft: ["in_review", "scheduled", "published"],
  in_review: ["draft", "scheduled", "published"],
  scheduled: ["draft", "in_review", "published"],
  published: ["draft"],
};

/** Workflow rules: draft → in_review → scheduled → published, and back to draft. */
export function canTransition(from: ContentStatus, to: ContentStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

const LIVE: readonly ContentStatus[] = ["scheduled", "published"];

/** Going live, or leaving live, needs `posts:publish`; moves between draft and review only edit rights. */
export function needsPublishRight(from: ContentStatus, to: ContentStatus): boolean {
  return LIVE.includes(from) || LIVE.includes(to);
}

// normalizeText trims; inline text nodes must keep their edge spaces ("a " + bold "b").
function normalizeInline(text: string, locale: PostTranslation["locale"]): string {
  const [, lead = "", core = "", tail = ""] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  return lead + normalizeText(core, locale) + tail;
}

function normalizeNode(node: RichTextNode, locale: PostTranslation["locale"]): RichTextNode {
  return {
    ...node,
    ...(node.text !== undefined && { text: normalizeInline(node.text, locale) }),
    ...(node.content && { content: node.content.map((child) => normalizeNode(child, locale)) }),
  };
}

const optional = (value: string | undefined, locale: PostTranslation["locale"]) =>
  value === undefined ? undefined : normalizeText(value, locale);

/** Canonical letters and digits of the locale on every stored text, so search finds them. */
export function normalizeTranslation(t: PostTranslation): PostTranslation {
  const body: RichTextDoc = { ...t.body, content: t.body.content.map((n) => normalizeNode(n, t.locale)) };
  return {
    ...t,
    title: normalizeText(t.title, t.locale),
    summary: optional(t.summary, t.locale),
    seoTitle: optional(t.seoTitle, t.locale),
    seoDescription: optional(t.seoDescription, t.locale),
    body,
  };
}

export const normalizeTranslations = (input: CreatePostInput["translations"]) =>
  input.map(normalizeTranslation);

/**
 * What a post holds after an update: a field left out stays; for the AI also the languages and short texts it
 * did not send.
 */
export function nextPostContent(actor: Actor, before: Post, input: UpdatePostInput) {
  return {
    categoryId: input.categoryId === undefined ? before.categoryId : input.categoryId,
    tagIds: input.tagIds ?? before.tagIds,
    coverMediaId: input.coverMediaId === undefined ? before.coverMediaId : input.coverMediaId,
    featured: input.featured ?? before.featured,
    translations: input.translations
      ? keepUnsentLanguages(actor, before.translations, normalizeTranslations(input.translations))
      : before.translations,
  };
}
