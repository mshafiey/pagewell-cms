import type { Permission, PluginState, WaitingCount } from "@pagewell/schemas";
import type { Deps } from "../deps.js";
import { type Collector, fail, pluginDeps } from "./context.js";
import type { PluginAdminCounter } from "./contract.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";
import { isPluginOn } from "./state.js";

// What waits for a person in an app, as a number on "Your site" (ADR 0105): "3 new messages".

/** Few, so the first screen stays short and quick. */
export const PLUGIN_COUNTERS_MAX = 3;
/** The first screen does not wait longer for one app's number. */
export const COUNTER_TIMEOUT_MS = 2000;

const NAME = /^[a-z][a-z0-9-]{0,30}$/;
const words = (text: string) => text.trim().length > 0 && text.length <= 60;

/** `admin.counter`: checked at start. */
export function addCounter({ plugin, claim, known }: Collector, counter: PluginAdminCounter): void {
  if (!NAME.test(counter.name) || !words(counter.one) || !words(counter.many))
    fail(plugin.id, `invalid counter: ${counter.name}`);
  claim(`counter ${counter.name}`);
  known(counter.permission);
  plugin.counters.push(counter);
  if (plugin.counters.length > PLUGIN_COUNTERS_MAX)
    fail(plugin.id, `at most ${PLUGIN_COUNTERS_MAX} counters`);
}

/** After `setup`, when every page is known: a number always leads to a page of its own app. */
export function checkCounters({ id, counters, adminPages }: InstalledPlugin): void {
  for (const { name, page } of counters)
    if (!adminPages.some((p) => p.name === page)) fail(id, `counter ${name}: no admin page ${page}`);
}

function inTime(count: Promise<number>): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out")), COUNTER_TIMEOUT_MS);
    count.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * The numbers above 0 of the apps that are on, for a person who `may` see each. A counter that fails or takes too
 * long is left out with a log line: it never holds or breaks the first screen.
 */
export async function countWaiting(
  registry: PluginRegistry,
  state: PluginState,
  deps: Deps,
  may: (permission: Permission) => boolean,
): Promise<WaitingCount[]> {
  const asked = registry
    .filter((plugin) => isPluginOn(state, plugin.id))
    .flatMap((plugin) => plugin.counters.filter((c) => may(c.permission)).map((c) => ({ plugin, ...c })));
  const answers = asked.map(async ({ plugin, name, page, one, many, count }) => {
    try {
      const n = await inTime(Promise.resolve(count(pluginDeps(deps))));
      if (!Number.isInteger(n) || n <= 0) return [];
      const icon = plugin.adminPages.find((p) => p.name === page)?.icon ?? "";
      return [{ path: `/apps/${plugin.id}/${page}`, icon, text: `${n} ${n === 1 ? one : many}` }];
    } catch (error) {
      deps.log.error("plugin.counter_failed", { plugin: plugin.id, counter: name, error: String(error) });
      return [];
    }
  });
  return (await Promise.all(answers)).flat();
}
