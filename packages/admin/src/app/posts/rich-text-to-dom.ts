import { embedPlayer, type RichTextDoc, type RichTextNode } from "@pagewell/schemas";

// Rich text JSON → the elements of the visual editor, made one by one, never from an HTML string.

const MARK_TAGS = { bold: "strong", italic: "em", underline: "u", strike: "s", code: "code" } as const;

const PART_LABELS: Partial<Record<RichTextNode["type"], string>> = {
  image: "Photo",
  callout: "Box",
  pair: "Good and bad boxes",
  product: "Product card",
  details: "Open and close part",
};

const PART_ATTRIBUTE = "data-part";
/** Part of every key, so a box copied from another browser tab is never taken for one of this tab. */
const PAGE_LOAD = Date.now();
/**
 * The parts shown as boxes. The element holds only a key, so pasted markup can never bring in a part of
 * its own, and a box that is moved or pasted again still finds its part.
 */
const parts = new Map<string, RichTextNode>();

/** What an element's box stands for: undefined = it is no box, null = a box this page did not make. */
export function partOf(el: Element): RichTextNode | null | undefined {
  const key = el.getAttribute(PART_ATTRIBUTE);
  return key === null ? undefined : (parts.get(key) ?? null);
}

export function docToNodes(doc: RichTextDoc, dom: Document): Node[] {
  return doc.content.map((node) => toElement(node, dom));
}

function element(dom: Document, tag: string, children: readonly Node[], attrs: Record<string, string> = {}) {
  const el = dom.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  for (const child of children) el.appendChild(child);
  return el;
}

const all = (nodes: readonly RichTextNode[] | undefined, dom: Document) =>
  (nodes ?? []).map((node) => toElement(node, dom));

function textNode(node: RichTextNode, dom: Document): Node {
  const text: Node = dom.createTextNode(node.text ?? "");
  return (node.marks ?? []).reduce(
    (inner, mark) =>
      mark.type === "link"
        ? element(dom, "a", [inner], { href: mark.attrs.href })
        : element(dom, MARK_TAGS[mark.type], [inner]),
    text,
  );
}

/** An empty line needs a `<br>`, else the browser gives it no height. */
const line = (tag: string, node: RichTextNode, dom: Document) =>
  element(dom, tag, node.content?.length ? all(node.content, dom) : [dom.createElement("br")]);

/** A list item's first paragraph stands directly in the `<li>`, as browsers write lists. */
function listItem(node: RichTextNode, dom: Document): Node {
  const [first, ...rest] = node.content ?? [];
  if (first?.type !== "paragraph") return element(dom, "li", all(node.content, dom));
  const text = first.content?.length ? all(first.content, dom) : [dom.createElement("br")];
  return element(dom, "li", [...text, ...all(rest, dom)]);
}

function orderedList(node: RichTextNode, dom: Document): Node {
  const { start, checks } = node.attrs ?? {};
  return element(dom, "ol", all(node.content, dom), {
    ...(start !== undefined && { start: String(start) }),
    ...(checks && { "data-checks": "" }),
  });
}

/** What the box of a part says: a player names its service and address, a photo its description. */
function partLabel({ type, attrs }: RichTextNode): string {
  const player = type === "embed" ? embedPlayer(attrs?.provider, attrs?.embedId) : null;
  if (player) return `${player.name}: ${player.link}`;
  return (type === "image" && attrs?.alt) || (PART_LABELS[type] ?? "Part");
}

/** A part that is not text: one box that names it, with a small picture when `picture` is given. */
export function partBox(node: RichTextNode, dom: Document, picture?: string): Element {
  const key = `${PAGE_LOAD}-${parts.size}`;
  parts.set(key, node);
  const box = element(dom, "div", [dom.createTextNode(partLabel(node))], {
    [PART_ATTRIBUTE]: key,
    contenteditable: "false",
    // A keyboard reaches the box too; the editor then shows what can be done with it.
    tabindex: "0",
    dir: "auto",
  });
  if (picture) box.prepend(element(dom, "img", [], { src: picture, alt: "" }));
  return box;
}

/** Gives a photo's box another description. */
export function describePhoto(box: Element, alt: string): void {
  const key = box.getAttribute(PART_ATTRIBUTE) ?? "";
  const node = parts.get(key);
  if (node?.type !== "image") return;
  const described: RichTextNode = {
    type: "image",
    attrs: { mediaId: node.attrs?.mediaId, ...(alt && { alt }) },
  };
  parts.set(key, described);
  if (box.lastChild) box.lastChild.textContent = partLabel(described);
}

function toElement(node: RichTextNode, dom: Document): Node {
  switch (node.type) {
    case "text":
      return textNode(node, dom);
    case "hardBreak":
      return dom.createElement("br");
    case "paragraph":
      return line("p", node, dom);
    case "heading":
      return line(`h${node.attrs?.level ?? 2}`, node, dom);
    case "bulletList":
      return element(dom, "ul", all(node.content, dom));
    case "orderedList":
      return orderedList(node, dom);
    case "listItem":
      return listItem(node, dom);
    case "blockquote":
      return element(dom, "blockquote", all(node.content, dom));
    case "codeBlock": {
      const language = node.attrs?.language;
      return element(dom, "pre", all(node.content, dom), language ? { "data-language": language } : {});
    }
    case "horizontalRule":
      return dom.createElement("hr");
    default:
      return partBox(node, dom);
  }
}
