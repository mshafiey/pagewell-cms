import { describe, expect, it } from "vitest";
import { createTestDeps } from "../testing/index.js";
import { pluginJobs } from "./jobs.js";
import { turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const registry = createPluginRegistry([
  withSetup("joba", (ctx) => {
    ctx.jobs.add({ name: "often", every: "run", run: async () => "a" });
    ctx.jobs.add({ name: "weekly", every: "week", run: async () => "b" });
  }),
]);

describe("plugin jobs", () => {
  it("are listed by tier with the plugin's name", () => {
    expect(pluginJobs(registry, "run").map((j) => j.name)).toEqual(["joba: often"]);
    expect(pluginJobs(registry, "week").map((j) => j.name)).toEqual(["joba: weekly"]);
  });

  it("run only while the plugin is on", async () => {
    const t = await createTestDeps();
    const [job] = pluginJobs(registry, "run");
    expect(await job?.run(t.deps)).toBe("off");
    await turnOn(t, "joba");
    expect(await job?.run(t.deps)).toBe("a");
  });

  it("refuse a bad name, an unknown tier and the same name twice", () => {
    const add = (id: string, name: string, every: string) =>
      withSetup(id, (ctx) => ctx.jobs.add({ name, every: every as "run", run: async () => null }));
    expect(() => createPluginRegistry([add("jobb", "Bad", "run")])).toThrow(/invalid job/);
    expect(() => createPluginRegistry([add("jobc", "x", "daily")])).toThrow(/invalid job/);
    const twice = withSetup("jobd", (ctx) => {
      ctx.jobs.add({ name: "x", every: "run", run: async () => null });
      ctx.jobs.add({ name: "x", every: "week", run: async () => null });
    });
    expect(() => createPluginRegistry([twice])).toThrow(/twice/);
  });
});
