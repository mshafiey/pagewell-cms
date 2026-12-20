import { checkTheme, type LiveTheme } from "@pagewell/render";
import { BlockSchema, type PluginState } from "@pagewell/schemas";
import { type PluginBlockEntry, pluginBlockEntries } from "../blocks/plugin-blocks.js";
import { type Collector, fail } from "./context.js";
import type { PluginContext } from "./contract.js";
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

/** `blocks.add`: a section kind `<plugin id>-<name>`, checked at start like a theme file. */
export function blocks({ plugin, claim }: Collector): PluginContext["blocks"] {
  return {
    add(block) {
      const kind = `${plugin.id}-${block.name}`;
      if (!BLOCK_NAME.test(block.name) || kind.length > 40)
        fail(plugin.id, `invalid block name: ${block.name}`);
      if (CORE_KINDS.has(kind)) fail(plugin.id, `block ${kind} has the name of a core block`);
      if (!block.label.trim() || block.label.length > 60) fail(plugin.id, `invalid block label: ${kind}`);
      const css = block.css ?? "";
      checkLook(plugin.id, `section-${kind}`, block.template, css);
      claim(`block ${block.name}`);
      plugin.blocks.push({
        kind,
        pluginId: plugin.id,
        label: block.label,
        fields: block.fields,
        template: block.template,
        css,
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
