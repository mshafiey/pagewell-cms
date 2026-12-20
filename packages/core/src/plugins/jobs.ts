import type { Deps } from "../deps.js";
import { type Collector, fail, pluginDeps } from "./context.js";
import type { PluginContext, PluginJob } from "./contract.js";
import type { PluginRegistry } from "./installed.js";
import { pluginIsOn } from "./state-check.js";

const JOB_NAME = /^[a-z][a-z0-9-]{0,30}$/;
const EVERY = new Set<PluginJob["every"]>(["run", "week"]);

/** `jobs.add`: background work the server's jobs runner calls, on every adapter. */
export function jobs({ plugin, claim }: Collector): PluginContext["jobs"] {
  return {
    add(job) {
      if (!JOB_NAME.test(job.name) || !EVERY.has(job.every)) fail(plugin.id, `invalid job: ${job.name}`);
      claim(`job ${job.name}`);
      plugin.jobs.push({
        name: `${plugin.id}: ${job.name}`,
        every: job.every,
        async run(deps) {
          // Settings from the cache: one query at most per runner call, shared by every plugin job.
          if (!(await pluginIsOn(deps, plugin.id))) return "off";
          return job.run(pluginDeps(deps));
        },
      });
    },
  };
}

/** The plugin jobs for one tier, in config order, each with the plugin-on check wrapped in. */
export const pluginJobs = (
  registry: PluginRegistry,
  every: PluginJob["every"],
): { name: string; run(deps: Deps): Promise<unknown> }[] =>
  registry.flatMap((plugin) => plugin.jobs.filter((job) => job.every === every));
