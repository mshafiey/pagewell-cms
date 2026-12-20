import type { Item, Locale, PluginScreenField } from "@pagewell/schemas";
import type { ScreenList } from "./apps.api";

/** What the form inputs hold: text for text, number and choice inputs, a flag for checkboxes. */
export type FormValues = Record<string, string | boolean>;

export const ITEM_STATUS: Record<Item["status"], string> = {
  draft: "Draft",
  published: "Live",
  changed: "Live, with changes not live yet",
};

/** The form's values for an item, or empty ones for a new item. */
export function formValues(
  fields: readonly PluginScreenField[],
  data: Record<string, unknown> = {},
): FormValues {
  const values: FormValues = {};
  for (const f of fields) {
    const value = data[f.key];
    values[f.key] =
      f.kind === "checkbox" ? value === true : value === undefined || value === null ? "" : String(value);
  }
  return values;
}

/**
 * The item data to save. An empty optional input is left out (not saved as ""), numbers become
 * numbers; anything that does not fit, the server's schema refuses with a message per field.
 */
export function itemData(fields: readonly PluginScreenField[], values: FormValues): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    const value = values[f.key];
    if (f.kind === "checkbox") data[f.key] = value === true;
    else if (typeof value === "string" && value.trim() !== "") {
      data[f.key] = f.kind === "number" && Number.isFinite(Number(value)) ? Number(value) : value;
    }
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
