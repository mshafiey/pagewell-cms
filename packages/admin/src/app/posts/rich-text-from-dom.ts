import type { RichTextDoc, RichTextNode } from "@pagewell/schemas";
import { linkAddress } from "./link-address";
import { partOf } from "./rich-text-to-dom";

// The elements of the visual editor (or of pasted HTML) → rich text JSON. Only the node types and marks
// named here come out: every other element gives its text alone.

type Mark = NonNullable<RichTextNode["marks"]>[number];
type SimpleMark = Exclude<Mark["type"], "link">;

const TAG_MARKS: Readonly<Record<string, SimpleMark>> = {
  STRONG: "bold",
  B: "bold",
  EM: "italic",
  I: "italic",
  U: "underline",
  S: "strike",
  STRIKE: "strike",
  DEL: "strike",
  CODE: "code",
};

const TEXT = 3;
const ELEMENT = 1;
const SKIPPED = new Set(["SCRIPT", "STYLE", "TITLE", "META", "LINK", "TEMPLATE", "HEAD"]);
const BLOCKS = new Set([
  ..."P DIV UL OL LI BLOCKQUOTE PRE HR H1 H2 H3 H4 H5 H6 SECTION ARTICLE HEADER FOOTER MAIN".split(" "),
  ..."TABLE TBODY THEAD TR TD TH FIGURE FIGCAPTION BODY".split(" "),
]);

const isElement = (node: Node): node is Element => node.nodeType === ELEMENT;
const isBlock = (node: Node): boolean =>
  isElement(node) && (BLOCKS.has(node.nodeName) || [...node.childNodes].some(isBlock));

export function nodesToDoc(nodes: Iterable<Node>): RichTextDoc {
  const content = blocks(nodes);
  const last = content.at(-1);
  // An empty last line is only the place to write on.
  if (last?.type === "paragraph" && !last.content?.length) content.pop();
  return { type: "doc", content };
}

/**
 * What was pasted: its HTML when it has some, else one paragraph per line of the plain text.
 * `DOMParser` makes a separate document that runs no script and loads nothing.
 */
export function pastedDoc(html: string, plain: string): RichTextDoc {
  if (html) return nodesToDoc(new DOMParser().parseFromString(html, "text/html").body.childNodes);
  const lines = plain.split(/\r?\n/).filter((line) => line.trim());
  return {
    type: "doc",
    content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
  };
}

/** Block elements one by one; the loose text and inline elements between them become paragraphs. */
function blocks(nodes: Iterable<Node>): RichTextNode[] {
  const out: RichTextNode[] = [];
  let loose: Node[] = [];
  const endLine = () => {
    const content = inlineOf(loose);
    // Spaces between two blocks are the page's layout, not text; a lone `<br>` is an empty line.
    const written = content.some((n) => n.text?.trim()) || loose.some((n) => n.nodeName === "BR");
    if (written) out.push({ type: "paragraph", content });
    loose = [];
  };
  for (const node of nodes) {
    if (!isBlock(node)) {
      loose.push(node);
      continue;
    }
    endLine();
    out.push(...blockNodes(node as Element));
  }
  endLine();
  return out;
}

function blockNodes(el: Element): RichTextNode[] {
  const part = partOf(el);
  if (part !== undefined) return part ? [part] : [];
  const heading = /^H([1-6])$/.exec(el.nodeName);
  if (heading)
    return [{ type: "heading", attrs: { level: Number(heading[1]) }, content: inlineOf(el.childNodes) }];
  switch (el.nodeName) {
    case "UL":
      return [{ type: "bulletList", content: listItems(el) }];
    case "OL":
      return [{ type: "orderedList", ...listAttrs(el), content: listItems(el) }];
    case "BLOCKQUOTE":
      return [{ type: "blockquote", content: blocks(el.childNodes) }];
    case "PRE":
      return [codeBlock(el)];
    case "HR":
      return [{ type: "horizontalRule" }];
    default:
      if ([...el.childNodes].some(isBlock)) return blocks(el.childNodes);
      return [{ type: "paragraph", content: inlineOf(el.childNodes) }];
  }
}

function listAttrs(el: Element): Pick<RichTextNode, "attrs"> {
  const start = Number.parseInt(el.getAttribute("start") ?? "", 10);
  const checks = el.getAttribute("data-checks") !== null;
  if (Number.isNaN(start) && !checks) return {};
  return { attrs: { ...(!Number.isNaN(start) && { start }), ...(checks && { checks }) } };
}

/** Some browsers put a nested list next to its item, not in it: it goes to the item before it. */
function listItems(el: Element): RichTextNode[] {
  const items: RichTextNode[] = [];
  for (const child of el.childNodes) {
    if (!isElement(child)) continue;
    const content = blocks(child.nodeName === "LI" ? child.childNodes : [child]);
    const before = items.at(-1);
    if (child.nodeName !== "LI" && before) before.content?.push(...content);
    else
      items.push({
        type: "listItem",
        content: content.length ? content : [{ type: "paragraph", content: [] }],
      });
  }
  return items;
}

function codeBlock(el: Element): RichTextNode {
  const text = inlineOf(el.childNodes)
    .map((node) => (node.type === "hardBreak" ? "\n" : (node.text ?? "")))
    .join("");
  const attrs = { language: el.getAttribute("data-language") };
  return { type: "codeBlock", attrs, content: text ? [{ type: "text", text }] : [] };
}

/** The mark an inline element gives its text. Word processors write bold and italic as styles. */
function marksOf(el: Element): Mark[] {
  if (el.nodeName === "A") {
    const href = linkAddress(el.getAttribute("href") ?? "");
    return href ? [{ type: "link", attrs: { href } }] : [];
  }
  const style = el.getAttribute("style") ?? "";
  if (/font-weight:\s*(normal|400)/.test(style)) return [];
  const tag = TAG_MARKS[el.nodeName];
  if (tag) return [{ type: tag }];
  const marks: Mark[] = [];
  if (/font-weight:\s*(bold|[6-9]00)/.test(style)) marks.push({ type: "bold" });
  if (/font-style:\s*italic/.test(style)) marks.push({ type: "italic" });
  return marks;
}

/** The inner mark comes first, as the public renderer reads them; a mark counts once. */
const withMarks = (inner: readonly Mark[], outer: readonly Mark[]) => [
  ...inner,
  ...outer.filter((mark) => !inner.some((m) => m.type === mark.type)),
];

function inlineOf(nodes: Iterable<Node>): RichTextNode[] {
  const out: RichTextNode[] = [];
  collectInline(nodes, [], out);
  // A `<br>` at the end only gives the line its height.
  if (out.at(-1)?.type === "hardBreak") out.pop();
  return out;
}

function collectInline(nodes: Iterable<Node>, marks: readonly Mark[], out: RichTextNode[]): void {
  for (const node of nodes) {
    if (node.nodeType === TEXT) addText(node.textContent ?? "", marks, out);
    else if (node.nodeName === "BR") out.push({ type: "hardBreak" });
    else if (isElement(node) && !SKIPPED.has(node.nodeName))
      collectInline(node.childNodes, withMarks(marksOf(node), marks), out);
  }
}

/** Text next to text with the same marks is one piece. */
function addText(text: string, marks: readonly Mark[], out: RichTextNode[]): void {
  if (!text) return;
  const before = out.at(-1);
  if (before?.type === "text" && JSON.stringify(before.marks ?? []) === JSON.stringify(marks))
    before.text = `${before.text}${text}`;
  else out.push({ type: "text", text, ...(marks.length > 0 && { marks: [...marks] }) });
}
