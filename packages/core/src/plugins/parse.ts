import { AppError, type FieldErrors } from "../errors.js";
import type { Parser } from "./contract.js";

/** Parses with a plugin's schema; a failure is a `validation` error with field messages (never the value). */
export function parseOrThrow<T>(parser: Parser<T>, value: unknown, message: string): T {
  const parsed = parser.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: FieldErrors = {};
  for (const issue of parsed.error?.issues ?? []) {
    const key = issue.path.map(String).join(".") || "_";
    fields[key] = [...(fields[key] ?? []), issue.message];
  }
  throw new AppError("validation", message, fields);
}
