import { z } from "zod";
import { type Block, BlockSchema } from "./block.js";
import { isLinesField } from "./block-parts.js";
import { isWordsField } from "./common.js";

/** `words`: text of one language (a string or a rich text). Other fields are ids, links, dates and choices. */
export type ChangeField = (value: unknown, path: string, words: boolean) => unknown;

function walk(schema: unknown, value: unknown, path: string, change: ChangeField): unknown {
  if (value === undefined || value === null) return value;
  if (schema instanceof z.ZodType && isWordsField(schema)) return change(value, path, true);
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault)
    return walk(schema.unwrap(), value, path, change);
  if (schema instanceof z.ZodArray && Array.isArray(value))
    return value.map((item, i) => walk(schema.element, item, `${path}.${i}`, change));
  if (schema instanceof z.ZodObject && typeof value === "object") {
    const fields = Object.entries(value).map(([key, v]) => [
      key,
      walk(schema.shape[key], v, `${path}.${key}`, change),
    ]);
    return Object.fromEntries(fields);
  }
  return typeof value === "string" ? change(value, path, false) : value;
}

/** A copy of a section with every text and id field changed. `path` is the one `set_section` takes: `data.items.2.title`. */
export function mapBlockFields(block: Block, change: ChangeField): Block {
  const schema = BlockSchema.options.find((o) => o.shape.type.value === block.type);
  return { ...block, data: walk(schema?.shape.data, block.data, "data", change) } as Block;
}

function lineKeys(schema: unknown, out: Set<string>): Set<string> {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault)
    return lineKeys(schema.unwrap(), out);
  if (schema instanceof z.ZodArray) return lineKeys(schema.element, out);
  if (schema instanceof z.ZodObject) {
    for (const [key, field] of Object.entries(schema.shape)) {
      if (isLinesField(field)) out.add(key);
      else lineKeys(field, out);
    }
  }
  return out;
}

/**
 * The names of a kind's one-item-per-line fields (`features`, `tags`), at any depth. By name, not path:
 * a kind must not use the same name for a lines field and a plain one.
 */
export const BLOCK_LINE_KEYS: ReadonlyMap<string, ReadonlySet<string>> = new Map(
  BlockSchema.options.map((o) => [o.shape.type.value, lineKeys(o.shape.data, new Set())]),
);
