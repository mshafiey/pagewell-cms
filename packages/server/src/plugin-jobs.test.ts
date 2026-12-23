import { updateSettings } from "@pagewell/core";
import { createPluginRegistry, definePlugin, type PluginJob } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { WEEKLY_KEY } from "./jobs.js";
import { testSite } from "./public/public.test-utils.js";
import { createServer } from "./server.js";

function sweeper(calls: string[], weekly: PluginJob["run"] = async () => "ok") {
  return definePlugin({
    id: "sweeper",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Sweeper", what: "Cleans up.", adds: "two jobs.", icon: "grid" },
    permissions: [],
    setup(ctx) {
      ctx.jobs.add({
        name: "tick",
        every: "run",
        run: async (deps) => {
          calls.push(`tick ${"authSecret" in deps.config}`);
        },
      });
      ctx.jobs.add({ name: "sweep", every: "week", run: weekly });
    },
  });
}

async function setUp(weekly?: PluginJob["run"]) {
  const site = await testSite(["en"]);
  const calls: string[] = [];
  const server = createServer({ plugins: createPluginRegistry([sweeper(calls, weekly)]) });
  const turnOn = () => updateSettings(site.deps, site.owner, { plugins: { sweeper: "on" } });
  /** Runs the jobs `times` times; answers every run's report. */
  const runs = async (times: number) => {
    const reports = [];
    for (let run = 0; run < times; run++) reports.push(await server.runJobs(site.platform));
    return reports;
  };
  return { ...site, calls, server, turnOn, runs };
}

describe("plugin jobs", () => {
  it("run in their tier after core's while the plugin is on, without the server secret", async () => {
    const s = await setUp();
    await s.turnOn();
    const reports = await s.runs(6);
    expect(reports[0]?.ran.indexOf("sweeper: tick")).toBeGreaterThan(
      reports[0]?.ran.indexOf("send webhooks") ?? 0,
    );
    // The weekly round: core's four jobs, then the plugin's, one per run.
    expect(reports[4]?.ran.slice(-1)).toEqual(["sweeper: sweep"]);
    expect(reports[5]?.ran).not.toContain("sweeper: sweep");
    expect(s.calls).toEqual(Array(6).fill("tick false"));
  });

  it("do nothing while the plugin is off", async () => {
    const s = await setUp();
    await s.server.runJobs(s.platform);
    expect(s.calls).toEqual([]);
  });

  it("a failing weekly plugin job is reported but does not make the core weekly jobs run again soon", async () => {
    const s = await setUp(() => Promise.reject(new Error("boom")));
    await s.turnOn();
    const reports = await s.runs(5);
    expect(reports[4]?.failed).toEqual(["sweeper: sweep"]);
    s.platform.clock.advance(2 * 3600 * 1000);
    expect(await s.platform.kv.get(WEEKLY_KEY)).not.toBeNull();
    expect((await s.server.runJobs(s.platform)).ran).not.toContain("weekly backup");
  });
});
