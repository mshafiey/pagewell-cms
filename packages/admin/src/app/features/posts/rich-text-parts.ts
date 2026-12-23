import { EMBED_NAMES, EMBED_REFUSED, embedFromLink } from "@pagewell/schemas";
import { Extension, type JSONContent, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import type { IconName } from "../../shared/ui/icon";

// TipTap nodes for every rich-text node the schema allows beyond StarterKit (images, embeds and the 14.23 post
// parts), so opening and saving a post keeps them (15.5). Attrs default to null; `sanitizeDoc` drops nulls,
// so the saved JSON matches what was loaded. The editor shows each part as a simple labelled box.

type Attrs = Record<string, unknown>;

/** Reads one `data-pw-*` value back (a string or a boolean); anything else is dropped. The schema checks it on save. */
function readData(el: HTMLElement, name: string): unknown {
  const raw = el.getAttribute(`data-pw-${name}`);
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    return typeof v === "string" || typeof v === "boolean" ? v : null;
  } catch {
    return null;
  }
}

/** Attributes kept as they are; written as `data-pw-*` so copy and paste inside the editor keeps them. */
const attrs =
  (...names: string[]) =>
  () =>
    Object.fromEntries(
      names.map((n) => [
        n,
        {
          default: null,
          parseHTML: (el: HTMLElement) => readData(el, n),
          renderHTML: (a: Attrs) => (a[n] == null ? {} : { [`data-pw-${n}`]: JSON.stringify(a[n]) }),
        },
      ]),
    );

type View = { node: { attrs: Attrs }; HTMLAttributes: Attrs };

const label = (a: Attrs, text: string, ...keys: string[]) =>
  [text, ...keys.map((k) => a[k]).filter((v) => typeof v === "string" && v)].join(" · ");

/** A box with a title line the owner cannot type into (it is an attribute) and the editable content below. */
function boxed(name: string, title: (a: Attrs) => string, tag = "div") {
  return ({ node, HTMLAttributes }: View) =>
    [
      tag,
      { ...HTMLAttributes, class: `pw-part pw-${name}`, "data-part": name },
      ["p", { class: "pw-part-t", contenteditable: "false" }, title(node.attrs)],
      ["div", 0],
    ] as const;
}

/** A part without content (photo, video, product): one labelled line. */
function atom(name: string, text: (a: Attrs) => string) {
  return ({ node, HTMLAttributes }: View) =>
    ["div", { ...HTMLAttributes, class: "pw-part pw-atom", "data-part": name }, text(node.attrs)] as const;
}

const KIND_NAMES: Record<string, string> = {
  info: "Info box",
  recipe: "Recipe",
  facts: "Facts",
  good: "Do",
  bad: "Don't",
};

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes: attrs("kind", "title"),
  parseHTML: () => [{ tag: 'aside[data-part="callout"]', contentElement: ":scope > div" }],
  renderHTML: boxed(
    "callout",
    (a) => label(a, KIND_NAMES[String(a.kind ?? "info")] ?? "Box", "title"),
    "aside",
  ),
});

export const Pair = Node.create({
  name: "pair",
  group: "block",
  content: "callout callout",
  parseHTML: () => [{ tag: 'div[data-part="pair"]' }],
  renderHTML: () => ["div", { class: "pw-part pw-pair", "data-part": "pair" }, 0],
});

export const Details = Node.create({
  name: "details",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes: attrs("title", "open"),
  parseHTML: () => [{ tag: 'div[data-part="details"]', contentElement: ":scope > div" }],
  renderHTML: boxed("details", (a) => label(a, "Stage", "title")),
});

export const Product = Node.create({
  name: "product",
  group: "block",
  atom: true,
  addAttributes: attrs("title", "price", "href", "mediaId"),
  parseHTML: () => [{ tag: 'div[data-part="product"]' }],
  renderHTML: atom("product", (a) => label(a, "Product card", "title", "price")),
});

export const Image = Node.create({
  name: "image",
  group: "block",
  atom: true,
  addAttributes: attrs("mediaId", "alt"),
  parseHTML: () => [{ tag: 'div[data-part="image"]' }],
  renderHTML: atom("image", (a) => label(a, "Photo", "alt")),
});

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes: attrs("provider", "embedId"),
  parseHTML: () => [{ tag: 'div[data-part="embed"]' }],
  renderHTML: atom("embed", (a) => label(a, "Video or audio", "provider", "embedId")),
});

/** `checks` on numbered lists: steps the reader can tick off. */
export const ListChecks = Extension.create({
  name: "listChecks",
  addGlobalAttributes: () => [{ types: ["orderedList"], attributes: attrs("checks")() }],
});

export const PART_NODES = [Callout, Pair, Details, Product, Image, Embed, ListChecks];

/** Every extension of the post editor: StarterKit plus the parts. */
export const editorExtensions = () => [StarterKit, ...PART_NODES];

/** Parts added at the cursor (15.5). `make` may ask for a photo or a link; null = cancelled. */
export interface Part {
  label: string;
  icon: IconName;
  make: (ask: Ask) => JSONContent | null | Promise<JSONContent | null>;
}
interface Ask {
  photo: () => Promise<string | undefined>;
  text: (question: string) => string | null;
}

const para = (): JSONContent => ({ type: "paragraph" });
const box = (kind: string): JSONContent => ({ type: "callout", attrs: { kind }, content: [para()] });

export const EMBED_PART = "Video or audio from another site";
export const EMBED_ASK = `Paste the link (${EMBED_NAMES})`;

export const PARTS: Part[] = [
  {
    label: "Photo",
    icon: "photo",
    make: async (ask) => {
      const mediaId = await ask.photo();
      return mediaId ? { type: "image", attrs: { mediaId } } : null;
    },
  },
  {
    label: EMBED_PART,
    icon: "layout",
    // A link that cannot be a player is asked once more, with the allowed services named (24.18).
    make: (ask) => {
      const first = ask.text(EMBED_ASK);
      const attrs = first ? (embedFromLink(first) ?? embedFromLink(ask.text(EMBED_REFUSED) ?? "")) : null;
      return attrs ? { type: "embed", attrs } : null;
    },
  },
  { label: "Info box", icon: "sparkle", make: () => box("info") },
  {
    label: "Tick-off steps",
    icon: "check",
    make: () => ({
      type: "orderedList",
      attrs: { checks: true },
      content: [{ type: "listItem", content: [para()] }],
    }),
  },
  { label: "Do and don't", icon: "grid", make: () => ({ type: "pair", content: [box("good"), box("bad")] }) },
  {
    label: "Product card",
    icon: "bag",
    make: (ask) => {
      const title = ask.text("Product name")?.trim();
      if (!title) return null;
      const price = ask.text("Price (optional)")?.trim();
      const href = ask.text("Link (optional)")?.trim();
      return { type: "product", attrs: { title, ...(price && { price }), ...(href && { href }) } };
    },
  },
  {
    label: "Stage that opens",
    icon: "chevrons",
    make: (ask) => {
      const title = ask.text("Stage title")?.trim();
      return title ? { type: "details", attrs: { title }, content: [para()] } : null;
    },
  },
];
