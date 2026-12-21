import { AppError, type FieldErrors } from "../errors.js";
import type { Parser } from "./contract.js";

/**
 * Parses with a plugin's schema; a failure is a `validation` error with field messages (never the
 * value). `at` puts the field names under one key ("fa.note") when the value is a part of the body.
 */
export function parseOrThrow<T>(parser: Parser<T>, value: unknown, message: string, at?: string): T {
  const parsed = parser.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: FieldErrors = {};
  for (const issue of parsed.error?.issues ?? []) {
    const path = at === undefined ? issue.path : [at, ...issue.path];
    const key = path.map(String).join(".") || "_";
    fields[key] = [...(fields[key] ?? []), issue.message];
  }
  throw new AppError("validation", message, fields);
}
