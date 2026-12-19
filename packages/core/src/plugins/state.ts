import type { PluginState } from "@pagewell/schemas";

/**
 * The one on/off rule. A plugin that is not listed is off; `trial` and `licensed` count as on.
 * Own keys only, so a plugin id such as `constructor` can never read a prototype value.
 */
export function isPluginOn(state: PluginState, id: string): boolean {
  const status = Object.hasOwn(state, id) ? state[id] : undefined;
  return status !== undefined && status !== "off";
}

/** Whether the operator lets this site have the plugin. No list: every plugin is allowed. */
export function mayHavePlugin(allowed: readonly string[] | undefined, id: string): boolean {
  return allowed === undefined || allowed.includes(id);
}
