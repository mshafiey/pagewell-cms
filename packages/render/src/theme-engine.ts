// The theme template engine: a small, logic-less Mustache subset. Data is always escaped; only
// server-made fields whose name ends in "Html" (rich text, pictures, platform parts) are printed as they are.

import { escapeHtml } from "./internal/escape.js";

export type Node =
  | string
  | { readonly k: "var"; readonly path: readonly string[]; readonly raw: boolean }
  | { readonly k: "sec" | "not"; readonly path: readonly string[]; readonly body: Template }
  | { readonly k: "part"; readonly name: string };
export type Template = readonly Node[];

/** A template that cannot be parsed or rendered; `at` is the character offset in the source (-1 at render). */
export class TemplateError extends Error {
  readonly at: number;
  constructor(message: string, at: number) {
    super(message);
    this.at = at;
  }
}

/** Partials nest at most this deep: a partial that includes itself stops here instead of running forever. */
export const MAX_PART_DEPTH = 12;
/** Part uses in one page: far above a real page (50 cards with a picture each), far below 10 ms of CPU. */
export const MAX_PART_USES = 5_000;

const TAG = /\{\{\s*([#^/>!]?)\s*([^{}]*?)\s*\}\}/g;
const NAME = /^(?:\.|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)$/;
const PART_NAME = /^[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)*$/;

type Open = { node: { k: "sec" | "not"; path: string[]; body: Node[] }; name: string; at: number };

const pathOf = (name: string, at: number): string[] => {
  if (!NAME.test(name)) throw new TemplateError(`"${name}" is not a field name`, at);
  return name === "." ? [] : name.split(".");
};

/** Adds one tag to the tree; opens and closes sections on `stack`. */
function addTag(sig: string, name: string, at: number, out: Node[], stack: Open[]): void {
  if (sig === ">") {
    if (!PART_NAME.test(name)) throw new TemplateError(`"${name}" is not a part name`, at);
    out.push({ k: "part", name });
  } else if (sig === "#" || sig === "^") {
    const node = { k: sig === "#" ? ("sec" as const) : ("not" as const), path: pathOf(name, at), body: [] };
    out.push(node);
    stack.push({ node, name, at });
  } else if (sig === "/") {
    if (stack.pop()?.name !== name) throw new TemplateError(`{{/${name}}} closes nothing that is open`, at);
  } else if (sig !== "!") {
    const path = pathOf(name, at);
    out.push({ k: "var", path, raw: (path.at(-1) ?? "").endsWith("Html") });
  }
}

/** Parses a template once; the result is plain data and can be cached per theme version. */
export function parseTemplate(src: string): Template {
  const triple = src.indexOf("{{{");
  if (triple >= 0)
    throw new TemplateError("Triple braces are not allowed: a field ending in Html prints as it is", triple);
  const root: Node[] = [];
  const stack: Open[] = [];
  const out = () => stack.at(-1)?.node.body ?? root;
  let last = 0;
  for (const m of src.matchAll(TAG)) {
    if (m.index > last) out().push(src.slice(last, m.index));
    last = m.index + m[0].length;
    addTag(m[1] ?? "", m[2] ?? "", m.index, out(), stack);
  }
  const open = stack.pop();
  if (open) throw new TemplateError(`{{#${open.name}}} is never closed`, open.at);
  if (last < src.length) out().push(src.slice(last));
  return root;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

const step = (v: unknown, key: string): unknown =>
  isRecord(v) && Object.hasOwn(v, key) ? v[key] : undefined;

/** The first context (innermost first) that has the first name, then down the rest of the path. */
function lookup(stack: readonly unknown[], path: readonly string[]): unknown {
  const [head, ...rest] = path;
  if (head === undefined) return stack[0];
  const owner = stack.find((c) => isRecord(c) && Object.hasOwn(c, head));
  return rest.reduce(step, step(owner, head));
}

const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

const isEmpty = (v: unknown) => !v || (Array.isArray(v) && v.length === 0);

export type Parts = Readonly<Record<string, Template>>;

/** One render: the parts, and how often they were used (parts that use each other many times cost CPU). */
type Run = { parts: Parts; uses: number; each?: EachItem | undefined };

/** Called with each item of a list the template repeats, its HTML and the list: the editor's preview wraps sections. */
export type EachItem = (item: unknown, html: string, index: number, list: readonly unknown[]) => string;

function run(t: Template, stack: readonly unknown[], r: Run, depth: number): string {
  let html = "";
  for (const n of t) html += typeof n === "string" ? n : one(n, stack, r, depth);
  return html;
}

function one(n: Exclude<Node, string>, stack: readonly unknown[], r: Run, depth: number): string {
  if (n.k === "var") {
    const s = text(lookup(stack, n.path));
    return n.raw ? s : escapeHtml(s);
  }
  if (n.k === "part") return usePart(n.name, stack, r, depth);
  const v = lookup(stack, n.path);
  if (n.k === "not") return isEmpty(v) ? run(n.body, stack, r, depth) : "";
  return isEmpty(v) ? "" : section(n.body, v, stack, r, depth);
}

/** A part by name, inside the CPU limits; an unknown part prints nothing. */
function usePart(name: string, stack: readonly unknown[], r: Run, depth: number): string {
  const own = Object.hasOwn(r.parts, name) ? r.parts[name] : undefined;
  const part = own ?? (name === "section" ? sectionPart(stack, r.parts) : undefined);
  if (!part) return "";
  if (++r.uses > MAX_PART_USES)
    throw new TemplateError(`A page uses parts more than ${MAX_PART_USES} times`, -1);
  if (depth >= MAX_PART_DEPTH)
    throw new TemplateError(`Parts nest deeper than ${MAX_PART_DEPTH} at "${name}"`, -1);
  return run(part, stack, r, depth + 1);
}

/** `{{>section}}` without a theme part of that name draws the section at hand with `section-<kind>`. */
function sectionPart(stack: readonly unknown[], parts: Parts): Template | undefined {
  const kind = (stack[0] as { kind?: unknown } | null)?.kind;
  return typeof kind === "string" && /^[a-z0-9-]{1,40}$/.test(kind) ? parts[`section-${kind}`] : undefined;
}

/** A list repeats the body per item; any other true value shows it once, with the value on top of the stack. */
function section(body: Template, v: unknown, stack: readonly unknown[], r: Run, depth: number): string {
  if (!Array.isArray(v)) return run(body, v === true ? stack : [v, ...stack], r, depth);
  let html = "";
  for (let i = 0; i < v.length; i++) {
    const out = run(body, [v[i], ...stack], r, depth);
    html += r.each ? r.each(v[i], out, i, v) : out;
  }
  return html;
}

/** Renders a parsed template with data and the theme's (and platform's) parts. */
export function renderTemplate(t: Template, data: unknown, parts: Parts = {}, each?: EachItem): string {
  return run(t, [data], { parts, uses: 0, each }, 0);
}
