import { embedPlayer, type RichTextDoc, type RichTextNode } from "@pagewell/schemas";

// Rich text JSON → Markdown for the AI to read, the way back of `markdownToDoc`. Parts Markdown cannot say
// (callout, pair, product, details, underline) are written as close as possible, with a warning.
type Mark = NonNullable<RichTextNode["marks"]>[number];
type Ctx = { warn: (message: string) => void };

const mdEscape = (s: string) =>
  s.replace(/([\\`*_[\]~]|^[#>+-])/gm, "\\$1").replace(/^(\d+)([.)])/gm, "$1\\$2");

/** One mark around Markdown text; `bold` says the text is bold too, so italic never makes "***x***". */
function wrapMark(out: string, mark: Mark, bold: boolean, ctx: Ctx): string {
  switch (mark.type) {
    case "bold":
      return `**${out}**`;
    case "italic":
      return bold ? `_${out}_` : `*${out}*`;
    case "strike":
      return `~~${out}~~`;
    case "link":
      return `[${out}](${mark.attrs.href.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
    case "underline":
      ctx.warn("Underline has no Markdown; it was left out");
      return out;
    default:
      return out;
  }
}

function wrapText(text: string, marks: Mark[] = [], ctx: Ctx): string {
  const isCode = marks.some((m) => m.type === "code");
  const code = isCode && !text.includes("`");
  if (isCode && !code) ctx.warn("Code with a ` is shown as plain text");
  const bold = marks.some((m) => m.type === "bold");
  return marks.reduce((out, mark) => wrapMark(out, mark, bold, ctx), code ? `\`${text}\`` : mdEscape(text));
}

function inline(nodes: RichTextNode[] | undefined, ctx: Ctx): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return "\\\n";
      if (n.type === "text") return wrapText(n.text ?? "", n.marks, ctx);
      return block(n, ctx);
    })
    .join("");
}

const indent = (text: string, by: string) =>
  text
    .split("\n")
    .map((line, i) => (i === 0 || !line ? line : by + line))
    .join("\n");

function listItems(node: RichTextNode, ctx: Ctx): string {
  const start = node.attrs?.start ?? 1;
  return (node.content ?? [])
    .map((item, i) => {
      const bullet = node.type === "orderedList" ? `${start + i}. ` : "- ";
      // A nested list follows its text directly; other blocks of one item are split by a blank line.
      const body = (item.content ?? [])
        .map((c, j) => (j === 0 ? "" : /List$/.test(c.type) ? "\n" : "\n\n") + block(c, ctx))
        .join("");
      return bullet + indent(body, " ".repeat(bullet.length));
    })
    .join("\n");
}

const quoted = (text: string) =>
  text
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");

function part(node: RichTextNode, ctx: Ctx): string {
  ctx.warn(
    `A "${node.type}" part is shown as a quote; sending it back as Markdown turns it into a plain quote`,
  );
  const title = node.attrs?.title ? `**${mdEscape(node.attrs.title)}**\n\n` : "";
  return quoted(title + blocks(node.content, ctx));
}

function block(node: RichTextNode, ctx: Ctx): string {
  switch (node.type) {
    case "paragraph":
      return inline(node.content, ctx);
    case "heading":
      return `${"#".repeat(node.attrs?.level ?? 2)} ${inline(node.content, ctx)}`;
    case "bulletList":
    case "orderedList":
      return listItems(node, ctx);
    case "blockquote":
      return quoted(blocks(node.content, ctx));
    case "codeBlock":
      return `\`\`\`${node.attrs?.language ?? ""}\n${node.content?.[0]?.text ?? ""}\n\`\`\``;
    case "horizontalRule":
      return "---";
    case "image":
      return `![${mdEscape(node.attrs?.alt ?? "")}](media:${node.attrs?.mediaId ?? ""})`;
    // A player is its link alone on a line; `markdownToDoc` reads it back as the same player.
    case "embed":
      return embedPlayer(node.attrs?.provider, node.attrs?.embedId)?.link ?? "";
    default:
      return part(node, ctx);
  }
}

const blocks = (nodes: RichTextNode[] | undefined, ctx: Ctx) =>
  (nodes ?? []).map((n) => block(n, ctx)).join("\n\n");

/** A rich text doc → Markdown and the warnings (each said once). */
export function docToMarkdown(doc: RichTextDoc): { markdown: string; warnings: string[] } {
  const warnings = new Set<string>();
  return { markdown: blocks(doc.content, { warn: (w) => warnings.add(w) }), warnings: [...warnings] };
}
