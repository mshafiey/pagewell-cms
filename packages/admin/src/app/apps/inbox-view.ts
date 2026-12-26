import type { PluginScreenField } from "@pagewell/schemas";

// How an inbox entry reads: plain text from its fields, never markup (Angular escapes it as well).

/** One line of an entry: the field's label and its value as text. `href`: an address to write to or a number to call. */
export type EntryRow = { label: string; value: string; href?: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function asText(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join(", ");
  if (isRecord(value))
    return Object.entries(value)
      .map(([k, v]) => `${k}: ${asText(v)}`)
      .join("; ");
  return String(value);
}

// Strict on purpose: the visitor typed it, so nothing that could add a second receiver or a subject becomes a link.
const EMAIL = /^[\p{L}\p{N}._+-]{1,64}@[\p{L}\p{N}.-]{1,190}\.\p{L}{2,24}$/u;
const PHONE = /^\+?[\d ()/.-]{5,30}$/;

/** `mailto:` or `tel:` for a field named `email` or `phone`, when the value is exactly one of these. */
export function contactLink(key: string, value: string): string | undefined {
  if (key === "email" && EMAIL.test(value))
    return `mailto:${value.split("@").map(encodeURIComponent).join("@")}`;
  // "+49 (0)30 …": the 0 in brackets is only dialled without the country code.
  if (key === "phone" && PHONE.test(value))
    return `tel:${value.replace(/^(\+.*?)\(0\)/, "$1").replace(/[^\d+]/g, "")}`;
  return undefined;
}

/** The entry's fields in the inbox's order, empty ones left out. */
export function entryRows(fields: readonly PluginScreenField[], data: unknown): EntryRow[] {
  const values = isRecord(data) ? data : {};
  return fields.flatMap((f) => {
    const value = asText(values[f.key]);
    const href = contactLink(f.key, value);
    return value ? [{ label: f.label, value, ...(href && { href }) }] : [];
  });
}

/** The list's name for an entry: its first text field (cut to 80 characters), else "Entry". */
export function entryTitle(fields: readonly PluginScreenField[], data: unknown): string {
  const first = fields.find((f) => f.kind === "text" || f.kind === "textarea");
  const value = first && isRecord(data) ? asText(data[first.key]) : "";
  if (!value) return "Entry";
  return value.length > 80 ? `${value.slice(0, 79)}…` : value;
}

/** A status as words: `dismissed` → "Dismissed", `in-review` → "In review". */
export const statusLabel = (status: string): string => {
  const words = status.replaceAll("-", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};
