import type { PluginScreenField } from "@pagewell/schemas";

/** A Zod 4 schema (or anything else) that can describe itself as JSON Schema. */
export type JsonSchemaSource = { toJSONSchema(): unknown };

type JsonProperty = {
  type?: unknown;
  enum?: unknown;
  maxLength?: unknown;
  title?: unknown;
  description?: unknown;
};

/** Text that may be longer than this gets a box with several lines. */
const LONG_TEXT = 200;

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

/** `readMore` → "Read more": a plain label when the schema gives none. */
const labelOf = (key: string) => {
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function kindOf(key: string, prop: JsonProperty): Pick<PluginScreenField, "kind" | "choices" | "maxLength"> {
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
  throw new Error(
    `screenFields: the admin form cannot draw the field "${key}" (text, number, yes/no or a choice only)`,
  );
}

/**
 * The form fields of a schema screen, made from the content type's Zod object: strings become text
 * inputs (long ones a text box), numbers number inputs, booleans checkboxes, string enums a choice.
 * The label is `labels[key]`, else the schema's `.meta({ title })` or `.describe()`, else the key.
 * Nested objects and lists are refused: give such a type its own admin route instead.
 */
export function screenFields(
  schema: JsonSchemaSource,
  labels: Record<string, string> = {},
): PluginScreenField[] {
  const json = schema.toJSONSchema() as { type?: unknown; properties?: Record<string, JsonProperty> };
  if (json.type !== "object" || !json.properties) throw new Error("screenFields: give a Zod object");
  return Object.entries(json.properties).map(([key, prop]) => ({
    key,
    label: labels[key] ?? text(prop.title) ?? text(prop.description) ?? labelOf(key),
    ...kindOf(key, prop),
  }));
}
