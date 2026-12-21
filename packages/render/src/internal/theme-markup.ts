import { LINK_FIELD_NAMES } from "@pagewell/schemas";
import { cssIssues } from "./theme-css.js";

// The markup check of a template, run on the source with `{{…}}` read as tokens. Only allowed tags
// and attributes; inside a tag only an escaped field in a quoted value, a section only inside class="…". So
// nothing a template leaves out or repeats at render time can join into markup.
// The platform writes <html>, <head> and <body>: a layout is what goes inside <body>.

const TAGS = new Set(
  (
    "a abbr address article aside b bdi bdo blockquote br caption cite code col colgroup data dd del details dfn " +
    "div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hgroup hr i img ins kbd li main mark nav ol p " +
    "picture pre q rp rt ruby s samp section small source span strong sub summary sup table tbody td tfoot th " +
    "thead time tr u ul var wbr svg g path circle rect line polyline polygon ellipse"
  ).split(" "),
);
/** Attribute names a theme may use, besides `data-*` and `aria-*` (no `on*`, `ping`, `srcdoc`, `formaction`…). */
const ATTRS = new Set(
  (
    "class id title lang dir hidden role tabindex style translate href target rel download hreflang type src " +
    "srcset sizes alt width height loading decoding media colspan rowspan headers scope datetime cite open start " +
    "reversed value span viewbox fill stroke stroke-width stroke-linecap stroke-linejoin d cx cy r rx ry x y x1 " +
    "y1 x2 y2 points transform opacity fill-rule clip-rule fill-opacity stroke-opacity preserveaspectratio focusable"
  ).split(" "),
);
const URL_ATTRS = new Set(["href", "src", "srcset", "cite"]);
/** These load a file as the page opens: only the site's own (no tracking from outside). */
const LOAD_ATTRS = new Set(["src", "srcset"]);
const OWN_FILE = /^\/(?:media|fonts)\/(?!.*\.\.)/;
/** A field may make a whole link only when the site data made it one: `url`/`href`, or `src` to load. */
const LINK_FIELD = new RegExp(`(?:^|\\.)(?:${LINK_FIELD_NAMES.join("|")})$`, "i");
const LOAD_FIELD = /(?:^|\.)(?:src|srcset)$/i;
/** Only HTML's own blanks: a browser does not read a no-break space as one, JavaScript's \s does. */
const BLANK = /[\t\n\f\r ]/;
const SAFE_URL = /^(?:\/|#|\?|https?:\/\/|mailto:|tel:)/i;
const MUSTACHE = /\{\{\s*([#^/>!]?)\s*([^{}]*?)\s*\}\}/y;
const NAME = /[a-zA-Z][a-zA-Z0-9-]*/y;
const ATTR = /[^\t\n\f\r />="'{]+/y;

type Token = { kind: string; name: string; end: number };
type Scan = { src: string; i: number; issues: string[] };

function token(s: Scan): Token | null {
  MUSTACHE.lastIndex = s.i;
  const m = MUSTACHE.exec(s.src);
  return m ? { kind: m[1] ?? "", name: m[2] ?? "", end: MUSTACHE.lastIndex } : null;
}
const read = (re: RegExp, s: Scan) => {
  re.lastIndex = s.i;
  const m = re.exec(s.src)?.[0] ?? "";
  s.i += m.length;
  return m;
};
const skipSpace = (s: Scan) => {
  while (s.src[s.i] === "/" || BLANK.test(s.src[s.i] ?? "")) s.i++;
};

type Value = { text: string; prefix: string; first: string | null; fields: number };

const SECTION_SPLIT = "A section must open and close inside the same value";

/** One `{{…}}` inside a quoted value: counted on `v` (a field) or `open` (a section); returns why it is refused. */
function valueToken(t: Token, attr: string, v: Value, open: string[]): string | null {
  if (t.kind === "#" || t.kind === "^" || t.kind === "/") {
    // Only in class: a left-out part of a link or of CSS could make a script link or an outside load.
    if (attr !== "class") return `A section may be inside class="…" only, not inside ${attr}`;
    if (t.kind !== "/") open.push(t.name);
    else if (open.pop() !== t.name) return SECTION_SPLIT;
    return null;
  }
  if (t.kind !== "" || t.name.endsWith("Html"))
    return `Only an escaped field may be inside ${attr}="…" (a field ending in Html prints markup)`;
  if (attr === "style") return "A field may not be inside style: use the brand colours";
  v.first ??= t.name;
  v.fields++;
  return null;
}

/** One quoted value: its literal text, the text before its first field, and that field. */
function quoted(s: Scan, attr: string): Value | null {
  const q = s.src[s.i++] as string;
  const v: Value = { text: "", prefix: "", first: null, fields: 0 };
  const open: string[] = [];
  while (s.i < s.src.length && s.src[s.i] !== q) {
    const t = s.src.startsWith("{{", s.i) ? token(s) : null;
    if (!t) {
      v.text += s.src[s.i++];
      if (v.first === null) v.prefix = v.text;
      continue;
    }
    s.i = t.end;
    const issue = valueToken(t, attr, v, open);
    if (issue) return fail(s, issue);
  }
  if (s.i >= s.src.length) return fail(s, `The value of ${attr} is not closed`);
  s.i++;
  return open.length > 0 ? fail(s, SECTION_SPLIT) : v;
}

function fail(s: Scan, message: string): null {
  s.issues.push(message);
  s.i = s.src.length;
  return null;
}

const plain = (text: string) => [...text].filter((c) => c > " ").join(""); // the blanks a browser skips

type UrlRule = { loads: boolean; ok: (start: string) => boolean };

/** No field: every part (each `srcset` candidate) starts where it may go; an empty part never loads. */
function literalUrlOk(attr: string, text: string, rule: UrlRule): boolean {
  const parts = attr === "srcset" ? text.split(",") : [text];
  return parts.every((p) => (plain(p) === "" ? !rule.loads : rule.ok(plain(p))));
}

/** With fields: a literal start that fixes where it goes, or one link field alone. */
function fieldUrlOk(attr: string, v: Value, rule: UrlRule): boolean {
  if (plain(v.prefix) !== "") return attr !== "srcset" && rule.ok(plain(v.prefix));
  const alone = v.fields === 1 && plain(v.text) === "";
  return alone && (rule.loads ? LOAD_FIELD : LINK_FIELD).test(v.first ?? "");
}

/** A link or a load. Entities other than &amp; are refused (a browser decodes them first). */
function urlIssue(attr: string, v: Value): string | null {
  if (/&(?!amp;)/i.test(v.text)) return `Only &amp; may be written as an entity in ${attr}`;
  const loads = LOAD_ATTRS.has(attr);
  const rule: UrlRule = { loads, ok: (start) => (loads ? OWN_FILE : SAFE_URL).test(start) };
  const good = v.fields === 0 ? literalUrlOk(attr, v.text, rule) : fieldUrlOk(attr, v, rule);
  if (good) return null;
  return loads
    ? `${attr} may load only the site's photos and fonts (/media/, /fonts/) or one src field`
    : `${attr}="${v.text.slice(0, 40)}": a link to the site, http(s), mail or phone, or one url field`;
}

/** Entities a browser decodes before it reads the value: only the four that write a character of markup. */
function entityIssue(attr: string, text: string): string | null {
  const allowed = attr === "style" ? /&/ : /&(?!(?:amp|lt|gt|quot);)/i;
  return allowed.test(text) ? `Write & as &amp; in ${attr} (other entities are not allowed there)` : null;
}

/** The attribute's name, or null (with the issue) when a theme may not use it. */
function attributeName(s: Scan): string | null {
  if (s.src.startsWith("{{", s.i))
    return fail(s, "A field inside a tag must be inside the quotes of a value");
  const name = read(ATTR, s).toLowerCase();
  if (!/^[a-z][a-z0-9-]*$/.test(name)) return fail(s, `"${name || s.src[s.i]}" is not an attribute name`);
  if (!ATTRS.has(name) && !/^(?:data|aria)-[a-z0-9-]+$/.test(name))
    return fail(s, `The attribute ${name} is not allowed in a theme`);
  return name;
}

function valueIssue(name: string, v: Value): string | null {
  if (URL_ATTRS.has(name)) return urlIssue(name, v);
  const css = name === "style" || /url\s*\(|\\/i.test(v.text);
  return entityIssue(name, v.text) ?? (css ? (cssIssues(v.text)[0] ?? null) : null);
}

const skipBlanks = (s: Scan) => {
  while (BLANK.test(s.src[s.i] ?? "")) s.i++;
};

/** One attribute; false when it was refused (the scan then stops). */
function attribute(s: Scan): boolean {
  const name = attributeName(s);
  if (name === null) return false;
  skipBlanks(s);
  if (s.src[s.i] !== "=") return true;
  s.i++;
  skipBlanks(s);
  const v =
    s.src[s.i] === '"' || s.src[s.i] === "'"
      ? quoted(s, name)
      : fail(s, `Put the value of ${name} in quotes`);
  const issue = v ? valueIssue(name, v) : null;
  if (issue) fail(s, issue);
  return v !== null && issue === null;
}

/** `<name …>` or `</name>`, from after the `<`. */
function tag(s: Scan) {
  if (s.src[s.i] === "/") s.i++;
  const name = read(NAME, s).toLowerCase();
  if (!TAGS.has(name)) {
    const hint = name === "form" ? ": use {{>pw.contactForm}} or {{>pw.search}}" : "";
    fail(s, `<${name || s.src.slice(s.i, s.i + 10)}> is not allowed in a theme${hint}`);
    return;
  }
  for (;;) {
    skipSpace(s);
    if (s.i >= s.src.length) return void fail(s, `<${name}> is not closed with >`);
    if (s.src[s.i] === ">") return void s.i++;
    if (!attribute(s)) return;
  }
}

/** Every markup problem of one template; it stops at the first one in a tag. */
export function markupIssues(src: string): string[] {
  const s: Scan = { src, i: 0, issues: [] };
  while (s.i < src.length) {
    const lt = src.indexOf("<", s.i);
    if (lt < 0) break;
    s.i = lt + 1;
    if (src.startsWith("!--", s.i)) fail(s, "Write a note as {{! … }}: an HTML comment is not allowed");
    else if (/[a-zA-Z/]/.test(src[s.i] ?? "")) tag(s);
    // A lone < could join with what a field, a section or the next file puts after it.
    else fail(s, "Write < as &lt; when it does not start a tag");
  }
  return s.issues;
}
