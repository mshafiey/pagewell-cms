// 32.9a: a theme file in the code dialog, made easy to read: long lines broken up, and coloured. Pure, no library
// (rule 8): the bits are drawn as text by Angular, never as HTML.

export type CodeKind = "" | "tag" | "attr" | "str" | "data" | "note" | "prop";
export type CodeBit = { text: string; kind: CodeKind };

/** A file written on few long lines (minified, or by an AI) gets one rule or one tag per line. */
const LONG = 160;

export function formatCode(name: string, text: string): string {
  if (!text.split("\n").some((l) => l.length > LONG)) return text;
  return name.endsWith(".css") ? formatCss(text) : text.replace(/>(?=<)/g, ">\n");
}

/** One declaration per line, two spaces per level. Strings and comments are copied as they are. */
function formatCss(css: string): string {
  let out = "";
  let depth = 0;
  const line = () => `\n${"  ".repeat(depth)}`;
  for (const [piece] of css.matchAll(/\/\*[\s\S]*?\*\/|"[^"]*"|'[^']*'|[{};]|[^{};"'/]+|\//g)) {
    if (piece === "{") {
      depth++;
      out = `${out.trimEnd()} {${line()}`;
    } else if (piece === "}") {
      depth = Math.max(0, depth - 1);
      out = `${out.trimEnd()}${line()}}${line()}`;
    } else if (piece === ";") out = `${out.trimEnd()};${line()}`;
    else out += out.endsWith(" ") || out.endsWith("\n") ? piece.trimStart() : piece;
  }
  return out.replace(/[ \t]+\n/g, "\n").trim();
}

const HTML =
  /(<!--[\s\S]*?--!?>|\{\{![\s\S]*?\}\})|(\{\{\{?[\s\S]*?\}\}\}?)|(<\/?[a-zA-Z][\w-]*|\/?>)|("[^"]*"|'[^']*')|([\w:@-]+)(?==)/g;
const CSS = /(\/\*[\s\S]*?\*\/)|("[^"]*"|'[^']*')|(@[\w-]+|var\(--[\w-]+\))|([\w-]+)(?=\s*:)|([{}])/g;

/** The file cut into coloured bits; together they are the text again. */
export function colourCode(name: string, text: string): CodeBit[] {
  return name.endsWith(".css") ? colourCss(text) : colourHtml(text);
}

function colourHtml(text: string): CodeBit[] {
  const bits: CodeBit[] = [];
  let at = 0;
  let inTag = false;
  for (const m of text.matchAll(HTML)) {
    push(bits, text.slice(at, m.index), "");
    const [all, note, data, tag, str, attr] = m;
    if (tag) inTag = !tag.endsWith(">");
    const kind: CodeKind = note
      ? "note"
      : data
        ? "data"
        : tag
          ? "tag"
          : !inTag
            ? ""
            : str
              ? "str"
              : attr
                ? "attr"
                : "";
    push(bits, all, kind);
    at = m.index + all.length;
  }
  push(bits, text.slice(at), "");
  return bits;
}

function colourCss(text: string): CodeBit[] {
  const bits: CodeBit[] = [];
  let at = 0;
  let depth = 0;
  // Text outside the braces is a selector (or the rule of an @media): coloured as a tag.
  const plain = (s: string) => push(bits, s, depth === 0 ? "tag" : "");
  for (const m of text.matchAll(CSS)) {
    plain(text.slice(at, m.index));
    const [all, note, str, data, prop, brace] = m;
    if (brace) depth = Math.max(0, depth + (brace === "{" ? 1 : -1));
    const kind: CodeKind = note
      ? "note"
      : str
        ? "str"
        : data
          ? "data"
          : prop && depth > 0
            ? "prop"
            : prop
              ? "tag"
              : "";
    push(bits, all, kind);
    at = m.index + all.length;
  }
  plain(text.slice(at));
  return bits;
}

function push(bits: CodeBit[], text: string, kind: CodeKind): void {
  if (!text) return;
  const last = bits.at(-1);
  if (last?.kind === kind) last.text += text;
  else bits.push({ text, kind });
}
