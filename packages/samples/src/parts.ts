import type { SamplePhoto, SamplePost } from "@pagewell/core/sandbox";
import type { CALLOUT_KINDS, RichTextDoc, RichTextNode } from "@pagewell/schemas";

// Small builders for the rich text of sample posts: they keep the sample files readable.

export const p = (text: string): RichTextNode => ({ type: "paragraph", content: [{ type: "text", text }] });
export const h2 = (text: string): RichTextNode => ({
  type: "heading",
  attrs: { level: 2 },
  content: [{ type: "text", text }],
});
const li = (text: string): RichTextNode => ({ type: "listItem", content: [p(text)] });
/** A box with a kind (facts, recipe, good, bad …), an optional title and lines of text. */
export const box = (
  kind: (typeof CALLOUT_KINDS)[number],
  title: string | undefined,
  ...lines: string[]
): RichTextNode => ({
  type: "callout",
  attrs: title ? { kind, title } : { kind },
  content: lines.map(p),
});
export const bullets = (...items: string[]): RichTextNode => ({ type: "bulletList", content: items.map(li) });
/** Steps a reader can tick off. */
export const checks = (...items: string[]): RichTextNode => ({
  type: "orderedList",
  attrs: { checks: true },
  content: items.map(li),
});
export const code = (text: string): RichTextNode => ({
  type: "codeBlock",
  content: [{ type: "text", text }],
});
export const quote = (text: string): RichTextNode => ({ type: "blockquote", content: [p(text)] });
/** A part that opens and closes. */
export const details = (title: string, ...lines: string[]): RichTextNode => ({
  type: "details",
  attrs: { title },
  content: lines.map(p),
});
/** Two boxes side by side (good / bad). */
export const pair = (good: RichTextNode, bad: RichTextNode): RichTextNode => ({
  type: "pair",
  content: [good, bad],
});
export const product = (title: string, price: string, href: string): RichTextNode => ({
  type: "product",
  attrs: { title, price, href },
});
export const docOf = (...content: RichTextNode[]): RichTextDoc => ({ type: "doc", content }) as RichTextDoc;

/**
 * Rich text from parts: "## " a heading, "> " a quote, "* a | b" a bullet list (key facts), else a paragraph.
 */
export function doc(...parts: string[]): RichTextDoc {
  const text = (s: string) => [{ type: "text" as const, text: s }];
  const paragraph = (s: string) => ({ type: "paragraph" as const, content: text(s) });
  return {
    type: "doc",
    content: parts.map((p) => {
      if (p.startsWith("## "))
        return { type: "heading" as const, attrs: { level: 2 as const }, content: text(p.slice(3)) };
      if (p.startsWith("> ")) return { type: "blockquote" as const, content: [paragraph(p.slice(2))] };
      if (p.startsWith("* "))
        return {
          type: "bulletList" as const,
          content: p
            .slice(2)
            .split(" | ")
            .map((item) => ({ type: "listItem" as const, content: [paragraph(item)] })),
        };
      return paragraph(p);
    }),
  };
}

type Text = { title: string; slug: string; summary: string; body: string[] };
type Meta = { category: string; tags: string[]; daysAgo: number; cover: SamplePhoto };

/** One post in every language: the body parts go through `doc` (quotes, key facts, headings). */
export const story = (key: string, m: Meta, en: Text, fa: Text, de: Text): SamplePost => ({
  key,
  ...m,
  t: {
    en: { ...en, body: doc(...en.body) },
    fa: { ...fa, body: doc(...fa.body) },
    de: { ...de, body: doc(...de.body) },
  },
});
