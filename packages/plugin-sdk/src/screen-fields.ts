import type { PluginScreenField, PluginScreenFlatField } from "@pagewell/schemas";

/**
 * A Zod 4 schema (or anything else) that can describe itself as JSON Schema. The form is drawn from
 * the input side (`io: "input"`), so a field that cleans what a person types (a transform) still gets an input.
 */
export type JsonSchemaSource = { toJSONSchema(params?: { io?: "input" | "output" }): unknown };

type JsonProperty = {
  type?: unknown;
  enum?: unknown;
  maxLength?: unknown;
  maxItems?: unknown;
  items?: JsonProperty;
  properties?: Record<string, JsonProperty>;
  title?: unknown;
  description?: unknown;
  /** `"photo"` from `PhotoIdSchema`: a media id. */
  input?: unknown;
};

/** Text that may be longer than this gets a box with several lines. */
const LONG_TEXT = 200;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

/** `readMore` → "Read more": a plain label when the schema gives none. */
const labelOf = (key: string) => {
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

type FlatKind = Pick<PluginScreenFlatField, "kind" | "choices" | "maxLength">;

function flatKindOf(prop: JsonProperty): FlatKind | undefined {
  if (prop.input === "photo" && prop.type === "string") return { kind: "photo" };
  if (Array.isArray(prop.enum) && prop.enum.every((v) => typeof v === "string")) {
    return { kind: "choice", choices: prop.enum as string[] };
  }
  if (prop.type === "string") {
    const max = typeof prop.maxLength === "number" ? prop.maxLength : undefined;
    return {
      kind: max !== undefined && max > LONG_TEXT ? "textarea" : "text",
      ...(max && { maxLength: max }),
    };
  }
  if (prop.type === "number" || prop.type === "integer") return { kind: "number" };
  if (prop.type === "boolean") return { kind: "checkbox" };
  return undefined;
}

/** A list of plain values: each entry is text, a number or one of a few choices. */
function listOf(prop: JsonProperty): Omit<PluginScreenField, "key" | "label"> | undefined {
  const entry = prop.items ? flatKindOf(prop.items) : undefined;
  if (!entry || entry.kind === "checkbox" || entry.kind === "photo") return undefined;
  const max = typeof prop.maxItems === "number" && prop.maxItems <= 100 ? prop.maxItems : undefined;
  return {
    kind: "list",
    item: entry.kind === "textarea" ? "text" : entry.kind,
    ...(entry.choices && { choices: entry.choices }),
    ...(max && { maxItems: max }),
  };
}

const cannotDraw = (key: string) =>
  new Error(
    `screenFields: the admin form cannot draw the field "${key}" (text, number, yes/no, a choice, a photo, a list of text, numbers or choices, or an object of those only)`,
  );

function fieldOf(key: string, prop: JsonProperty, label: string): PluginScreenField {
  const flat = flatKindOf(prop);
  if (flat) return { key, label, ...flat };
  if (prop.type === "array") {
    const list = listOf(prop);
    if (list) return { key, label, ...list };
  }
  if (prop.type === "object" && prop.properties) {
    return { key, label, kind: "group", fields: flatFields(prop.properties, key) };
  }
  throw cannotDraw(key);
}

function flatFields(properties: Record<string, JsonProperty>, parent: string): PluginScreenFlatField[] {
  return Object.entries(properties).map(([key, prop]) => {
    const flat = flatKindOf(prop);
    if (!flat) throw cannotDraw(`${parent}.${key}`);
    return { key, label: text(prop.title) ?? text(prop.description) ?? labelOf(key), ...flat };
  });
}

/**
 * The form fields of a schema screen, made from the content type's Zod object: strings become text
 * inputs (long ones a text box), numbers number inputs, booleans checkboxes, string enums a choice,
 * and a `PhotoIdSchema` a photo (picked or uploaded from the media library).
 * A list of those becomes a `list` (one entry per line, or a tick per choice), and an object of
 * them a `group` of inputs. The label is `labels[key]`, else the schema's `.meta({ title })` or
 * `.describe()`, else the key. Lists of objects and objects in objects are refused: give such a
 * type its own admin route instead.
 */
export function screenFields(
  schema: JsonSchemaSource,
  labels: Record<string, string> = {},
): PluginScreenField[] {
  const json = schema.toJSONSchema({ io: "input" }) as {
    type?: unknown;
    properties?: Record<string, JsonProperty>;
  };
  if (json.type !== "object" || !json.properties) throw new Error("screenFields: give a Zod object");
  return Object.entries(json.properties).map(([key, prop]) =>
    fieldOf(key, prop, labels[key] ?? text(prop.title) ?? text(prop.description) ?? labelOf(key)),
  );
}
