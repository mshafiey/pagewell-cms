import {
  type Block,
  type BlockEnvelope,
  BlockEnvelopeSchema,
  BlockSchema,
  PIE_RULE,
  pieTooBig,
} from "@pagewell/schemas";

import { checkPluginBlock, pluginBlock, pluginBlockKinds } from "./plugin-blocks.js";

type Issue = { path: PropertyKey[]; message: string };
type BlockParser = (typeof BlockSchema.options)[number];

// type → schema, core blocks only.
const blocks = new Map<string, BlockParser>(
  BlockSchema.options.map((option) => [option.shape.type.value, option] as const),
);

/** `path` is inside the block, e.g. `data.cta.href`; "" = the block itself. `block` = its type and id. */
export type BlockIssue = { index: number; path: string; message: string; block: string };

const MAX_ISSUES = 20;
/** Key names come from the caller (Zod quotes unknown keys too): keep them short. */
const cut = (s: string) => (s.length > 200 ? `${s.slice(0, 200)}…` : s);

/** Keys the input has but the parsed value dropped: fields the block does not know. */
function unknownKeys(input: unknown, parsed: unknown, path: string[] = []): string[][] {
  if (Array.isArray(input) && Array.isArray(parsed)) {
    return input.flatMap((item, i) => unknownKeys(item, parsed[i], [...path, String(i)]));
  }
  if (!isObject(input) || !isObject(parsed)) return [];
  return Object.keys(input).flatMap((key) =>
    Object.hasOwn(parsed, key) ? unknownKeys(input[key], parsed[key], [...path, key]) : [[...path, key]],
  );
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A Zod issue in plain words: a missing field reads "heading is required". */
function plain(issue: Issue): Issue {
  const name = issue.path.at(-1);
  const missing = typeof name === "string" && issue.message.endsWith("received undefined");
  return { path: issue.path, message: missing ? `${name} is required` : cut(issue.message) };
}

// A block has no look of its own; `hidden` sits next to `data`.
const NO_LOOK = "A block has no look of its own: the site's theme gives every section its look";
function unknownField(path: string[]): Issue {
  const [first, key] = path;
  if (first !== "data" || path.length !== 2) return { path, message: "Unknown field" };
  if (key === "hidden") return { path, message: "`hidden` goes next to `data`, not inside it" };
  if (key === "style" || key === "layout" || key === "background") return { path, message: NO_LOOK };
  return { path, message: "Unknown field" };
}

/** A plugin's block: its own schema, and in `strict` the same refusal of unknown fields. */
function checkOtherBlock(block: BlockEnvelope, strict: boolean): { issues: Issue[]; data?: BlockEnvelope } {
  const entry = pluginBlock(block.type);
  if (!entry) {
    const types = [...blocks.keys(), ...pluginBlockKinds()].join(", ");
    return { issues: [{ path: ["type"], message: `Unknown block type. Types: ${types}` }] };
  }
  const res = checkPluginBlock(entry, block);
  const unknown = strict && res.data ? unknownKeys(block.data, res.data.data, ["data"]) : [];
  return unknown.length
    ? { issues: unknown.map(unknownField) }
    : { ...res, issues: res.issues.map((i) => ({ path: [...i.path], message: i.message })) };
}

function checkBlock(block: BlockEnvelope, strict: boolean): { issues: Issue[]; data?: BlockEnvelope } {
  const schema = blocks.get(block.type);
  if (!schema) return checkOtherBlock(block, strict);
  const parsed = schema.safeParse(block);
  if (!parsed.success) return { issues: parsed.error.issues.map(plain) };
  if (pieTooBig(parsed.data as Block)) return { issues: [{ path: ["data", "points"], message: PIE_RULE }] };
  const unknown = strict ? unknownKeys(block, parsed.data) : [];
  if (unknown.length) return { issues: unknown.map(unknownField) };
  const env = BlockEnvelopeSchema.safeParse(parsed.data);
  return env.success ? { issues: [], data: env.data } : { issues: env.error.issues.map(plain) };
}

/**
 * Parsed blocks (defaults applied), or every problem in every block (at most 20). Messages never echo input
 * values; key names are cut to 200 characters. `strict` (the AI) also refuses fields a block does not know, instead of dropping them silently.
 */
export function parseBlocks(
  input: BlockEnvelope[],
  opts: { strict?: boolean } = {},
): { ok: true; blocks: BlockEnvelope[] } | { ok: false; issues: BlockIssue[] } {
  const out: BlockEnvelope[] = [];
  const issues: BlockIssue[] = [];
  const ids = new Set<string>();
  for (const [index, block] of input.entries()) {
    const name = cut(`${block.type} ${block.id}`);
    if (ids.has(block.id)) issues.push({ index, path: "id", message: "Duplicate block id", block: name });
    ids.add(block.id);
    const res = checkBlock(block, opts.strict ?? false);
    // The message is ours or already cut by `plain`: the list of types must stay whole.
    for (const i of res.issues)
      issues.push({ index, path: cut(i.path.map(String).join(".")), message: i.message, block: name });
    if (res.data) out.push(res.data);
  }
  return issues.length ? { ok: false, issues: issues.slice(0, MAX_ISSUES) } : { ok: true, blocks: out };
}
