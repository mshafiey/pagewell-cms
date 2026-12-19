import { EMPTY, type Html } from "../internal/html.js";

// Small helpers shared by the server-made parts.

/** `f(v)` when there is a text, else nothing. */
export const opt = (v: string | undefined, f: (s: string) => Html): Html => (v ? f(v) : EMPTY);

/** A text box with one item per line (or split by `by`). Empty lines are dropped. */
export const split = (s: string | undefined, by: string | RegExp = /\n/) =>
  (s ?? "")
    .split(by)
    .map((t) => t.trim())
    .filter(Boolean);
