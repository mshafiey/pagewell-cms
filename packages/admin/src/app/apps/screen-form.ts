import type { Item, Locale, PluginScreenField, PluginScreenFlatField } from "@pagewell/schemas";
import type { ScreenList } from "./apps.api";

/**
 * What the form inputs hold: text for text, number and choice inputs, a flag for checkboxes. A list
 * holds its entries one per line; a group's inputs sit under `<group>.<field>`.
 */
export type FormValues = Record<string, string | boolean>;

type Field = PluginScreenField | PluginScreenFlatField;

/** A list's entries as the form holds them: one per line, empty lines dropped. */
export const listEntries = (value: string | boolean | undefined): string[] =>
  typeof value === "string"
    ? value
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean)
    : [];

export const ITEM_STATUS: Record<Item["status"], string> = {
  draft: "Draft",
  published: "Live",
  changed: "Live, with changes not live yet",
};

function inputValue(f: Field, value: unknown): string | boolean {
  if (f.kind === "checkbox") return value === true;
  if (f.kind === "list") return Array.isArray(value) ? value.map(String).join("\n") : "";
  return value === undefined || value === null ? "" : String(value);
}

/** The form's values for an item, or empty ones for a new item. */
export function formValues(
  fields: readonly PluginScreenField[],
  data: Record<string, unknown> = {},
): FormValues {
  const values: FormValues = {};
  for (const f of fields) {
    if (f.kind !== "group") values[f.key] = inputValue(f, data[f.key]);
    else {
      const inner = data[f.key];
      const part = inner && typeof inner === "object" ? (inner as Record<string, unknown>) : {};
      for (const g of f.fields ?? []) values[`${f.key}.${g.key}`] = inputValue(g, part[g.key]);
    }
  }
  return values;
}

/** One input's saved value, or `undefined` to leave an empty optional input out. */
function savedValue(f: Field, value: string | boolean | undefined): unknown {
  if (f.kind === "checkbox") return value === true;
  const asNumber = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : v);
  if (f.kind === "list") {
    const entries = listEntries(value);
    if (!entries.length) return undefined;
    return "item" in f && f.item === "number" ? entries.map(asNumber) : entries;
  }
  if (typeof value !== "string" || value.trim() === "") return undefined;
  return f.kind === "number" ? asNumber(value) : value;
}

/** A group's object, or `undefined` while every input in it is empty or unticked. */
function groupValue(f: PluginScreenField, values: FormValues): Record<string, unknown> | undefined {
  const part: Record<string, unknown> = {};
  for (const g of f.fields ?? []) {
    const value = savedValue(g, values[`${f.key}.${g.key}`]);
    if (value !== undefined && value !== false) part[g.key] = value;
  }
  if (!Object.keys(part).length) return undefined;
  for (const g of f.fields ?? []) if (g.kind === "checkbox") part[g.key] ??= false;
  return part;
}

/**
 * The item data to save. An empty optional input, list or group is left out (not saved as ""),
 * numbers become numbers; anything that does not fit, the server's schema refuses with a message per field.
 */
export function itemData(fields: readonly PluginScreenField[], values: FormValues): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    const value = f.kind === "group" ? groupValue(f, values) : savedValue(f, values[f.key]);
    if (value !== undefined) data[f.key] = value;
  }
  return data;
}

/** The list's name for an item: its first text field, else its address. */
export function itemTitle(fields: readonly PluginScreenField[], item: Item): string {
  const first = fields.find((f) => f.kind === "text" || f.kind === "textarea");
  const value = first ? item.data[first.key] : undefined;
  return typeof value === "string" && value.trim() ? value : item.slug;
}

/**
 * The settings to save: the stored values with the form's fields replaced, so a setting the form does
 * not show keeps its value, and an emptied input goes back to the plugin's default.
 */
export function settingsBody(
  fields: readonly PluginScreenField[],
  stored: Record<string, unknown>,
  values: FormValues,
): Record<string, unknown> {
  const kept = Object.entries(stored).filter(([key]) => !fields.some((f) => f.key === key));
  return { ...Object.fromEntries(kept), ...itemData(fields, values) };
}

/**
 * The languages a guest preview link may show a draft item in: those its public page is shown in. None
 * without a page; for an item of every language, each site language, but only while it is saved in the
 * main one (the page reads it there); else the item's own language.
 */
export function itemShareLocales(
  page: ScreenList["page"],
  siteLocales: readonly Locale[],
  item: Item,
): Locale[] {
  if (!page) return [];
  if (!page.mainLocale) return [item.locale];
  return item.locale === page.mainLocale ? [...siteLocales] : [];
}
