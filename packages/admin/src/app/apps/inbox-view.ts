import type { PluginScreenField } from "@pagewell/schemas";

// How an inbox entry reads: plain text from its fields, never markup (Angular escapes it as well).

/** One line of an entry: the field's label and its value as text. */
export type EntryRow = { label: string; value: string };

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

/** The entry's fields in the inbox's order, empty ones left out. */
export function entryRows(fields: readonly PluginScreenField[], data: unknown): EntryRow[] {
  const values = isRecord(data) ? data : {};
  return fields.flatMap((f) => {
    const value = asText(values[f.key]);
    return value ? [{ label: f.label, value }] : [];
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
