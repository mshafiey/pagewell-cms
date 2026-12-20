import { checkTheme } from "@pagewell/render";
import { ThemeSchema } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { Deps } from "../deps.js";
import { changeParts } from "../modules/site-draft/site-draft.service.js";
import { requirePermission } from "../permissions/permissions.js";
import { isOneLine, pluginCssIssue } from "./blocks.js";
import { type Collector, fail } from "./context.js";
import type { PluginContext, PluginTheme } from "./contract.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

const THEME_NAME = /^[a-z][a-z0-9-]{0,30}$/;
/** Who may change the site preview: the same permission as `set_theme`. */
const PICK_PERMISSION = "pages:edit";

/** A plugin theme passes every check a theme must pass before Apply, plus logical CSS properties only. */
function checkPluginTheme(id: string, name: string, theme: unknown): void {
  const parsed = ThemeSchema.safeParse(theme);
  if (!parsed.success) fail(id, `theme ${name}: not a valid theme (name and files)`);
  const error = checkTheme(parsed.data.files).find((i) => i.level === "error");
  if (error) fail(id, `theme ${name}: ${error.file}: ${error.message}`);
  const physical = pluginCssIssue(parsed.data.files["theme.css"] ?? "");
  if (physical) fail(id, `theme ${name}: theme.css: ${physical}`);
}

/**
 * Puts the theme in the site preview, as one step the owner sees, applies or throws away like any other
 * change (the same checks as `set_theme`). Nothing goes live here; a person makes it live with Apply.
 */
async function draftTheme(deps: Deps, actor: Actor, theme: PluginTheme): Promise<{ step: string }> {
  const done = await changeParts(deps, actor, [{ op: "set_theme", theme: theme.theme }], null);
  return { step: done.result.step };
}

/**
 * `themes.add`: a whole theme the site can take, checked at start. Core adds the admin route that
 * picks it, `POST /themes/<name>`, with the preview's permission and the plugin-on check.
 */
export function themes({ plugin, claim }: Collector): PluginContext["themes"] {
  return {
    add(def) {
      if (!THEME_NAME.test(def.name)) fail(plugin.id, `invalid theme name: ${def.name}`);
      checkPluginTheme(plugin.id, def.name, def.theme);
      if (def.description !== undefined && !isOneLine(def.description))
        fail(plugin.id, `invalid theme description: ${def.name}`);
      const path = `/themes/${def.name}`;
      claim(`admin route POST ${path}`);
      const theme: PluginTheme = {
        id: `${plugin.id}:${def.name}`,
        theme: def.theme,
        ...(def.description !== undefined && { description: def.description }),
      };
      plugin.themes.push(theme);
      plugin.adminRoutes.push({
        method: "POST",
        path,
        permission: PICK_PERMISSION,
        async run({ deps, actor }) {
          if (!(await pluginIsOn(deps, plugin.id))) throw offPluginRoute();
          requirePermission(actor, PICK_PERMISSION);
          return draftTheme(deps, actor, theme);
        },
      });
      return theme;
    },
  };
}
