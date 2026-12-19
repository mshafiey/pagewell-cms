import type { ValidationTargets } from "hono";
import { validator } from "hono/validator";

/** Any Zod schema (structural, so this file needs no zod import). */
type Schema<T> = { parse(value: unknown): T };

/**
 * Route input checked with a schema from `@pagewell/schemas`. A failed check goes to `onError`
 * as a 400 with field errors. The route reads the result with `c.req.valid(target)`.
 */
export function validate<Target extends keyof ValidationTargets, T>(target: Target, schema: Schema<T>) {
  return validator(target, (value) => schema.parse(value));
}
