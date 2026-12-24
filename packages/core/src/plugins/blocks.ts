import { checkTheme, type LiveTheme } from "@pagewell/render";
import { BlockSchema, type PluginState } from "@pagewell/schemas";
import { type PluginBlockEntry, pluginBlockEntries } from "../blocks/plugin-blocks.js";
import { type Collector, fail } from "./context.js";
import type { PluginBlock, PluginContext } from "./contract.js";
import { isPluginOn } from "./state.js";

const BLOCK_NAME = /^[a-z][a-z0-9-]{0,30}$/;
const CORE_KINDS = new Set<string>(BlockSchema.options.map((o) => o.shape.type.value));
const MAX_TEMPLATE = 16 * 1024;
// Physical sides break right-to-left languages: plugins use logical properties only.
const PHYSICAL =
  /(?:^|[\s;{])(?:(?:margin|padding|border|inset)-(?:left|right)|left|right)\s*:|(?:text-align|float|clear)\s*:\s*(?:left|right)\b/i;

/** A plugin's CSS problem, or undefined: a theme's CSS checks, plus logical properties only. */
export function pluginCssIssue(css: string): string | undefined {
  if (PHYSICAL.test(css)) return "use logical properties (inline-start, inline-end), not left or right";
  return undefined;
}

/** A template (the part `name`) and its CSS pass the same checks as a theme's own files (parse, markup, RTL-safe CSS). */
export function checkLook(id: string, name: string, template: string, css: string): void {
  if (template.length > MAX_TEMPLATE || css.length > MAX_TEMPLATE) fail(id, `${name}: template too long`);
  const file = `${name}.html`;
  const issues = checkTheme({ [file]: template, "theme.css": css }).filter(
    (i) => i.level === "error" && (i.file === file || (i.file === "theme.css" && css !== "")),
  );
  const first = issues[0];
  if (first) fail(id, `${name}: ${first.file}: ${first.message}`);
  const physical = pluginCssIssue(css);
  if (physical) fail(id, `${name}: css: ${physical}`);
}

/** One plain line for the AI's design tools, 1 to 200 characters (a plugin in plain JS may send anything). */
export const isOneLine = (text: unknown): boolean =>
  typeof text === "string" && text.trim() !== "" && text.length <= 200 && !/[\r\n]/.test(text);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The sample as given when it is an object (block data always is) and the block's own schema takes it; else undefined. */
function checkSample(
  fields: PluginBlockEntry["fields"],
  sample: unknown,
): Record<string, unknown> | undefined {
  if (!isRecord(sample)) return undefined;
  const parsed = fields.safeParse(sample);
  return parsed.success && isRecord(parsed.data) ? sample : undefined;
}

/** A loader is a function with one line for the AI (plain JS may send anything). */
function checkLoad(
  id: string,
  kind: string,
  load: PluginBlock["load"],
): Pick<PluginBlockEntry, "load" | "adds"> {
  if (load === undefined) return {};
  if (typeof load?.run !== "function") fail(id, `block ${kind}: load.run is not a function`);
  if (!isOneLine(load.adds)) fail(id, `invalid block load.adds: ${kind}`);
  const run = load.run as PluginBlockEntry["load"];
  return { load: run, adds: load.adds };
}

const FORM_ADDS = "formHtml: the form visitors send, drawn by the server";

/**
 * The block's `form` as the page asks for it. The plugin's own forms are looked up at draw time, so a block may
 * be added before its form. A closed form shows nothing and a switched-off field is left out: core would refuse both.
 */
function checkBlockForm(
  { plugin }: Collector,
  kind: string,
  form: PluginBlock["form"],
): Pick<PluginBlockEntry, "form"> {
  if (form === undefined) return {};
  if (typeof form !== "function") fail(plugin.id, `block ${kind}: form is not a function`);
  return {
    form(call) {
      const view = form(call);
      if (!view) return null;
      const own = plugin.publicForms.find(({ name }) => name === view.name);
      if (!own) throw new Error(`No form of this plugin: ${view.name}`);
      const settings = plugin.settings && call.settings(plugin.settings);
      if (!own.isOpen(settings)) return null;
      const off = new Set(own.offFields(settings));
      const hidden = Object.entries(view.hidden ?? {}).filter(([name]) => !off.has(name));
      const { photos, ...rest } = view;
      return {
        ...rest,
        // Core would refuse photos of a form without them.
        ...(own.photos && photos && { photos }),
        inputs: view.inputs.filter(({ name }) => !off.has(name)),
        hidden: Object.fromEntries(hidden),
      };
    },
  };
}

/** `blocks.add`: a section kind `<plugin id>-<name>`, checked at start like a theme file. */
export function blocks(c: Collector): PluginContext["blocks"] {
  const { plugin, claim } = c;
  return {
    add(block) {
      const kind = `${plugin.id}-${block.name}`;
      if (!BLOCK_NAME.test(block.name) || kind.length > 40)
        fail(plugin.id, `invalid block name: ${block.name}`);
      if (CORE_KINDS.has(kind)) fail(plugin.id, `block ${kind} has the name of a core block`);
      if (!block.label.trim() || block.label.length > 60) fail(plugin.id, `invalid block label: ${kind}`);
      if (!isOneLine(block.description)) fail(plugin.id, `invalid block description: ${kind}`);
      const sample = checkSample(block.fields, block.sample);
      if (!sample) fail(plugin.id, `block ${kind}: the sample does not pass the block's fields`);
      const load = checkLoad(plugin.id, kind, block.load);
      const form = checkBlockForm(c, kind, block.form);
      const adds = [load.adds, form.form && FORM_ADDS].filter(Boolean).join("; ");
      const css = block.css ?? "";
      checkLook(plugin.id, `section-${kind}`, block.template, css);
      claim(`block ${block.name}`);
      plugin.blocks.push({
        kind,
        pluginId: plugin.id,
        label: block.label,
        description: block.description,
        fields: block.fields,
        sample,
        template: block.template,
        css,
        ...load,
        ...form,
        ...(adds && { adds }),
      });
    },
  };
}

const onBlocks = (plugins: PluginState): PluginBlockEntry[] =>
  pluginBlockEntries().filter((b) => isPluginOn(plugins, b.pluginId));

/**
 * The theme with the blocks of the plugins that are on: a theme's own `section-<kind>.html` wins over
 * the plugin's template, and the plugins' CSS comes before the theme's, so the theme can restyle it.
 * An off plugin's sections have no part, so they draw nothing. The key changes with the set of blocks.
 */
export function themeWithBlocks(theme: LiveTheme, plugins: PluginState): LiveTheme {
  const list = onBlocks(plugins);
  if (list.length === 0) return theme;
  const parts = Object.fromEntries(list.map((b) => [`section-${b.kind}.html`, b.template]));
  const css = list.map((b) => b.css).filter(Boolean);
  const files = {
    ...parts,
    ...theme.files,
    "theme.css": [...css, theme.files["theme.css"] ?? ""].join("\n"),
  };
  return { files, updatedAt: `${theme.updatedAt}|${list.map((b) => b.kind).join(",")}` };
}
