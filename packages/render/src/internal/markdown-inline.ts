import { HrefSchema, RICH_TEXT_LIMITS, type RichTextNode } from "@pagewell/schemas";

// Inline Markdown → rich text nodes: **bold**, *italic*, ~~strike~~, `code`, [text](href), hard breaks.
// Own small parser, no dependency. Anything it does not know stays plain text (never HTML).
type Mark = NonNullable<RichTextNode["marks"]>[number];
type Rule = { re: RegExp; make: (m: RegExpExecArray, marks: Mark[], ctx: InlineCtx) => RichTextNode[] };

/**
 * One conversion: where warnings go, and how many inline nodes it made. Past the schema's node limit the rest
 * stays plain text, so hostile "~~a~~a~~…" cannot burn CPU making nodes the schema refuses anyway.
 */
export interface InlineCtx {
  warn: (message: string) => void;
  made: number;
}

// Escaped characters become private-use placeholders while parsing, then come back as plain text.
const ESCAPABLE = "\\`*_{}[]()#+-.!~>|";
const hide = (s: string) =>
  s.replace(/\\([\\`*_{}[\]()#+\-.!~>|])/g, (_, c: string) =>
    String.fromCharCode(0xe000 + ESCAPABLE.indexOf(c)),
  );
const show = (s: string) => s.replace(/[\ue000-\ue0ff]/g, (c) => ESCAPABLE[c.charCodeAt(0) - 0xe000] ?? "");

const text = (value: string, marks: Mark[]): RichTextNode =>
  marks.length ? { type: "text", text: show(value), marks } : { type: "text", text: show(value) };

export const INNER_LINK_WARNING =
  "A link inside a link text is not supported: the inner link was dropped, its text was kept";
export const INLINE_IMAGE_WARNING =
  "An image inside a paragraph is not supported; its alt text was kept. Only uploaded photos can be shown: ![alt](media:<id>) on its own line";

const badAddress = (href: string) =>
  `Link "${href.slice(0, 60)}" is not a /path or https:// address; kept as plain text`;

/**
 * `<scheme:address>`: http or https with a good address is a link whose text is the address, the scheme saved
 * in small letters. Inside a link text it stays text and says so. Any other scheme or a bad address stays text
 * as written, with the warning of a bad link address, never the HTML one.
 */
function autolink(m: RegExpExecArray, marks: Mark[], ctx: InlineCtx): RichTextNode[] {
  const href = `${(m[1] ?? "").toLowerCase()}:${show(m[2] ?? "")}`;
  if (!/^https?:/.test(href) || !HrefSchema.safeParse(href).success) {
    ctx.warn(badAddress(href));
    return [text(m[0], marks)];
  }
  const shown = `${m[1]}:${m[2]}`;
  if (marks.some((mark) => mark.type === "link")) {
    ctx.warn(INNER_LINK_WARNING);
    return [text(shown, marks)];
  }
  return [text(shown, [...marks, { type: "link", attrs: { href } }])];
}

function link(m: RegExpExecArray, marks: Mark[], ctx: InlineCtx): RichTextNode[] {
  // No link in a link: say so.
  if (marks.some((mark) => mark.type === "link")) {
    ctx.warn(INNER_LINK_WARNING);
    return inline(m[1] ?? "", marks, ctx);
  }
  const href = show(m[2] ?? "");
  if (!HrefSchema.safeParse(href).success) {
    ctx.warn(badAddress(href));
    return inline(m[1] ?? "", marks, ctx);
  }
  return inline(m[1] ?? "", [...marks, { type: "link", attrs: { href } }], ctx);
}

/** The address part of a link: no spaces, brackets only as closed pairs, one level deep. */
export const LINK_ADDRESS = String.raw`(?:[^()\s]|\([^()\s]{0,500}\)){1,2000}`;
/** The text part of a link: "[…]" pairs one level deep are fine, never a lone "[" or "]".
 * Up to 500 parts, where a "[…]" pair counts as one. */
const LINK_TEXT = String.raw`(?:[^[\]\n]|\[[^[\]\n]{0,200}\]){1,500}`;
/** Not after "!": an image must not turn into a link. */
const LINK_RE = new RegExp(String.raw`(?<!!)\[(${LINK_TEXT})\]\((${LINK_ADDRESS})\)`, "g");

/** `<scheme:address>`, the scheme in any case. */
const AUTOLINK_RE = /<([a-z][a-z0-9+.-]{1,31}):([^\s<>]{1,2000})>/gi;
const IMAGE_RE = new RegExp(
  String.raw`!\[(${LINK_TEXT.replace("{1,500}", "{0,250}")})\]\((${LINK_ADDRESS})\)`,
  "g",
);

const wrap = (type: "bold" | "italic" | "strike") => (m: RegExpExecArray, marks: Mark[], ctx: InlineCtx) =>
  inline(m[1] ?? m[2] ?? "", [...marks, { type }], ctx);

// Order matters when two rules match at the same place: code first, then links, then ** before *.
const RULES: Rule[] = [
  { re: /`([^`\n]+)`/g, make: (m, marks) => [text(m[1] ?? "", [...marks, { type: "code" }])] },
  // No "<", ">" or space inside, so one pass.
  { re: AUTOLINK_RE, make: autolink },
  // The alt and the address take the same forms as a link's, so an image is never left as "![…](…)".
  {
    re: IMAGE_RE,
    make: (m, marks, ctx) => {
      ctx.warn(INLINE_IMAGE_WARNING);
      return [text(m[1] ?? "", marks)];
    },
  },
  // The text may hold "[…]" pairs and the address "(…)" pairs, one level deep; never a lone "["
  // or "(". In each part the two choices start with different characters, so every "[" fails fast and hostile
  // input stays linear. `link` checks the address with `HrefSchema`: `javascript:alert(1)` matches here and is
  // refused there.
  { re: LINK_RE, make: link },
  { re: /\*\*(?=\S)([^\n]+?)\*\*|__(?=\S)([^\n]+?)__/g, make: wrap("bold") },
  { re: /\*(?=\S)([^*\n]+?)\*|(?<![\p{L}\p{N}])_(?=\S)([^_\n]+?)_(?![\p{L}\p{N}])/gu, make: wrap("italic") },
  { re: /~~(?=\S)([^\n]+?)~~/g, make: wrap("strike") },
];

type Hit = { rule: Rule; m: RegExpExecArray };

/** Each rule's next match is kept until the scan passes it, so a paragraph is scanned about once per rule. */
function inline(s: string, marks: Mark[], ctx: InlineCtx): RichTextNode[] {
  const out: RichTextNode[] = [];
  const next = new Map<Rule, RegExpExecArray | null>();
  const earliest = (from: number): Hit | undefined => {
    let best: Hit | undefined;
    for (const rule of RULES) {
      let m = next.get(rule);
      if (m === undefined || (m && m.index < from)) {
        rule.re.lastIndex = from;
        m = rule.re.exec(s);
        next.set(rule, m);
      }
      if (m && (!best || m.index < best.m.index)) best = { rule, m };
    }
    return best;
  };
  let at = 0;
  if (ctx.made > RICH_TEXT_LIMITS.nodes) return [text(s, marks)];
  for (let hit = earliest(at); hit && ctx.made <= RICH_TEXT_LIMITS.nodes; hit = earliest(at)) {
    ctx.made++;
    if (hit.m.index > at) out.push(text(s.slice(at, hit.m.index), marks));
    out.push(...hit.rule.make(hit.m, marks, ctx));
    at = hit.m.index + hit.m[0].length;
  }
  if (at < s.length) out.push(text(s.slice(at), marks));
  return out;
}

const sameMarks = (a: RichTextNode, b: RichTextNode) => JSON.stringify(a.marks) === JSON.stringify(b.marks);

/** Joins neighbours with the same marks and drops empty text. */
function tidy(nodes: RichTextNode[]): RichTextNode[] {
  const out: RichTextNode[] = [];
  for (const node of nodes) {
    if (node.type === "text" && !node.text) continue;
    const last = out.at(-1);
    if (last?.type === "text" && node.type === "text" && sameMarks(last, node)) last.text += node.text ?? "";
    else out.push(node);
  }
  return out;
}

/**
 * The lines of one paragraph (or heading, list item) → text nodes. A line ending in two spaces or `\` keeps its
 * line break (hardBreak); other lines join with a space.
 */
export function parseInline(lines: string[], ctx: InlineCtx): RichTextNode[] {
  const nodes: RichTextNode[] = [];
  lines.forEach((raw, i) => {
    const slash = raw.endsWith("\\");
    const hard = (slash || raw.endsWith("  ")) && i < lines.length - 1;
    const line = (slash ? raw.slice(0, -1) : raw).trim();
    nodes.push(...inline(hide(line), [], ctx));
    if (i < lines.length - 1) nodes.push(hard ? { type: "hardBreak" } : { type: "text", text: " " });
  });
  return tidy(nodes);
}
