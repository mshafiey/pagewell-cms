import type { Item, Locale, PluginScreenField, PluginScreenFlatField } from "@pagewell/schemas";
import { asList, clean, type Data, type DataField } from "../forms/data-fields";
import type { ScreenList } from "./apps.api";

type Field = PluginScreenField | PluginScreenFlatField;

export const ITEM_STATUS: Record<Item["status"], string> = {
  draft: "Draft",
  published: "Live",
  changed: "Live, with changes not live yet",
};

/** The inputs `DataForm` draws for the fields an app declares. */
export const dataFields = (fields: readonly Field[]): DataField[] => fields.map(dataField);

function dataField(f: Field): DataField {
  const base = { key: f.key, label: f.label };
  const choices = f.choices ?? [];
  switch (f.kind) {
    case "text":
      return { ...base, kind: "text", max: f.maxLength };
    case "textarea":
      return { ...base, kind: "area", max: f.maxLength };
    case "checkbox":
      return { ...base, kind: "check" };
    case "choice":
      return { ...base, kind: "choice", choices };
    case "photo":
      return { ...base, kind: "photo" };
    case "list":
      return "item" in f && f.item === "choice"
        ? { ...base, kind: "ticks", choices }
        : { ...base, kind: "lines" };
    case "group":
      return {
        ...base,
        kind: "group",
        optional: true,
        fields: dataFields(("fields" in f && f.fields) || []),
      };
    default:
      return { ...base, kind: "number" };
  }
}

const asNumber = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : value);

/** One field's saved value, or `undefined` to leave an empty optional one out. */
function savedValue(f: Field, value: unknown): unknown {
  if (f.kind === "checkbox") return value === true;
  if (f.kind === "group") {
    const part = itemData(("fields" in f && f.fields) || [], (value ?? {}) as Data);
    return Object.values(part).some((v) => v !== false) ? part : undefined;
  }
  return value && "item" in f && f.item === "number" ? asList(value).map(asNumber) : value;
}

/**
 * The item data to save: the declared fields only. An empty optional input, list or group is left out
 * (not saved as ""); anything that does not fit, the server's schema refuses with a message per field.
 */
export function itemData(fields: readonly Field[], typed: Data): Data {
  const kept = clean(typed);
  const values = fields.map((f) => [f.key, savedValue(f, kept[f.key])] as const);
  return Object.fromEntries(values.filter(([, value]) => value !== undefined));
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
export function settingsBody(fields: readonly PluginScreenField[], stored: Data, values: Data): Data {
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
