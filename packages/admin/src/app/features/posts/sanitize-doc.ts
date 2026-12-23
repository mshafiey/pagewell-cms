import type { RichTextDoc } from "@pagewell/schemas";

type Json = { [key: string]: unknown };

function cleanMark(mark: Json): Json {
  if (mark.type !== "link") return { type: mark.type };
  const attrs = (mark.attrs ?? {}) as Json;
  return { type: "link", attrs: { href: attrs.href } };
}

/** TipTap writes every attr (nulls, `start: 1` on lists); the stored doc keeps only real values (15.5). */
function cleanAttrs(type: unknown, attrs: Json): Json | undefined {
  const kept = Object.entries(attrs).filter(
    ([k, v]) => v !== null && v !== undefined && !(type === "orderedList" && k === "start" && v === 1),
  );
  return kept.length ? Object.fromEntries(kept) : undefined;
}

function cleanNode(node: Json): Json {
  const out: Json = { ...node };
  if (node.attrs && typeof node.attrs === "object") {
    const attrs = cleanAttrs(node.type, node.attrs as Json);
    if (attrs) out.attrs = attrs;
    else delete out.attrs;
  }
  if (Array.isArray(node.marks)) out.marks = (node.marks as Json[]).map(cleanMark);
  if (Array.isArray(node.content)) out.content = (node.content as Json[]).map(cleanNode);
  return out;
}

/** TipTap adds target/rel/class to links and null attrs to nodes. The schema allows only `href` (ADR 0012) and real values, so strip the rest before save. */
export function sanitizeDoc(doc: unknown): RichTextDoc {
  const clean = cleanNode(doc as Json) as unknown as RichTextDoc;
  return { ...clean, content: withoutTail(clean.content) };
}

/** The editor keeps an empty line below a list or a box, to write on after it: no part of the post. */
function withoutTail(content: RichTextDoc["content"]): RichTextDoc["content"] {
  const last = content.at(-1);
  const isTail = content.length > 1 && last?.type === "paragraph" && !last.content?.length;
  return isTail ? content.slice(0, -1) : content;
}

export const EMPTY_DOC: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };
