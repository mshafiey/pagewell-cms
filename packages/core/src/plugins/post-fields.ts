import { type PluginScreenField, PluginScreenSchema } from "@pagewell/schemas";
import { type Collector, fail } from "./context.js";
import type { Parser, PluginContext } from "./contract.js";
import type { InstalledPlugin } from "./installed.js";
import { checkScreenFields } from "./screens.js";

// Extra typed fields a plugin adds to core posts (`postFields.add`): kept for the process like plugin
// blocks, since the post services and MCP tools have no registry at hand.

/** What `postFields.add` takes. */
export type PluginPostFieldsDef = {
  /** The box's name in the admin post form ("Corrections"). */
  label: string;
  /** One line the AI reads with `get_post` (at most 200 characters). */
  description: string;
  /** Checks every save; the stored value is what it returns. */
  schema: Parser<Record<string, unknown>>;
  /** The admin form, usually `screenFields(schema)`. */
  fields: readonly PluginScreenField[];
};

export type PluginPostFieldsEntry = Omit<PluginPostFieldsDef, "fields"> & {
  pluginId: string;
  fields: PluginScreenField[];
};

const entries = new Map<string, PluginPostFieldsEntry>();

/** Keeps a plugin's post fields for the process (a second registry with the same plugin replaces it). */
export function registerPluginPostFields(plugin: InstalledPlugin): void {
  if (plugin.postFields) entries.set(plugin.id, plugin.postFields);
}

/** The post fields of a plugin, if it declared any. */
export const pluginPostFields = (pluginId: string): PluginPostFieldsEntry | undefined =>
  entries.get(pluginId);

/** Every plugin's post fields, in config order. */
export const allPluginPostFields = (): PluginPostFieldsEntry[] => [...entries.values()];

/** `postFields.add`: once per plugin, a label and description, a schema and a valid form. */
export function postFields({ plugin, claim }: Collector): PluginContext["postFields"] {
  return {
    add(def) {
      const text = (v: unknown, max: number) => typeof v === "string" && v.trim() !== "" && v.length <= max;
      if (!text(def.label, 40)) fail(plugin.id, "postFields: label is 1 to 40 characters");
      if (!text(def.description, 200)) fail(plugin.id, "postFields: description is 1 to 200 characters");
      if (typeof def.schema?.safeParse !== "function") fail(plugin.id, "postFields: give a schema");
      const fields = PluginScreenSchema.shape.fields.safeParse(def.fields);
      if (!fields.success) fail(plugin.id, "postFields: invalid fields");
      checkScreenFields(plugin.id, "postFields", fields.data);
      claim("post fields");
      plugin.postFields = { ...def, pluginId: plugin.id, fields: fields.data };
    },
  };
}
