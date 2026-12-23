import { AppError } from "../errors.js";
import type { Collector } from "./context.js";
import { fail } from "./context.js";
import type { PluginPublicForm } from "./contract.js";

// A visitor form and its fields follow boolean settings of the plugin (ADR 0043, ADR 0089).

/**
 * Reads the boolean `key` of the plugin's settings. Checked at start, so a typo in the name fails the
 * start instead of closing the form or the field for good.
 */
function settingSwitch(c: Collector, what: string, key: string): (pluginSettings: unknown) => boolean {
  const { id, settings } = c.plugin;
  const defaults = settings?.safeParse({});
  const value = defaults?.success ? (defaults.data as Record<string, unknown>)[key] : undefined;
  if (typeof value !== "boolean") fail(id, `${what} must name a boolean field of the plugin's settings`);
  return (pluginSettings) => (pluginSettings as Record<string, unknown> | null)?.[key] === true;
}

/** The form's switch: always open without `enabledBy`. */
export function formSwitch(c: Collector, form: { name: string; enabledBy?: string }) {
  if (form.enabledBy === undefined) return () => true;
  return settingSwitch(c, `form ${form.name}: enabledBy`, form.enabledBy);
}

/** The fields whose setting is off, given the plugin's parsed settings. */
export function fieldSwitches<I>(
  c: Collector,
  name: string,
  switches: PluginPublicForm<I>["fieldsEnabledBy"] = {},
): (pluginSettings: unknown) => string[] {
  const isOn = Object.entries<string | undefined>(switches).flatMap(([field, key]) =>
    key === undefined ? [] : [{ field, on: settingSwitch(c, `form ${name}: fieldsEnabledBy.${field}`, key) }],
  );
  return (pluginSettings) => isOn.filter((s) => !s.on(pluginSettings)).map((s) => s.field);
}

/** Looks at what the visitor sent, before the plugin's schema could drop or rename a field. */
export function refuseOffFields(sent: unknown, off: readonly string[]) {
  if (typeof sent !== "object" || sent === null) return; // the plugin's schema answers for it
  const found = off.filter((field) => Object.hasOwn(sent, field));
  if (found.length === 0) return;
  const errors = Object.fromEntries(found.map((field) => [field, ["This form does not ask for this"]]));
  throw new AppError("validation", "Invalid input", errors);
}
