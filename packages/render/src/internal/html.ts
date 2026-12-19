import { escapeHtml } from "./escape.js";

// A tiny tagged template for the page renderer (ADR 0023): every value is escaped unless it is an
// `Html` value made here or by `raw`. Arrays are joined; `null`, `undefined` and booleans print nothing.

const SAFE = Symbol("pagewell.html");

/** Markup that is already safe to print. Only `html` and `raw` make it. */
export type Html = { readonly [SAFE]: string };

const safe = (text: string): Html => ({ [SAFE]: text });

const isHtml = (value: unknown): value is Html =>
  typeof value === "object" && value !== null && SAFE in value;

/** A value the templates may interpolate. */
export type HtmlValue = Html | string | number | boolean | null | undefined | readonly HtmlValue[];

function print(value: HtmlValue): string {
  if (value === null || value === undefined || typeof value === "boolean") return "";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return escapeHtml(value);
  if (isHtml(value)) return value[SAFE];
  if (Array.isArray(value)) return value.map(print).join("");
  // Not a value the types allow (a row that skipped its schema): printed as escaped text.
  return escapeHtml(String(value));
}

export function html(strings: TemplateStringsArray, ...values: readonly HtmlValue[]): Html {
  let out = strings[0] ?? "";
  values.forEach((value, i) => {
    out += print(value) + (strings[i + 1] ?? "");
  });
  return safe(out);
}

/** Prints text as it is. Only for our own CSS and markup made by the allow-list renderers. */
export const raw = (text: string): Html => safe(text);

export const toHtml = (value: Html): string => value[SAFE];

export const EMPTY: Html = safe("");
