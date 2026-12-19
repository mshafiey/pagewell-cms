import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { getSettings, SETTINGS_CACHE_KEY, updateSettings } from "./settings.service.js";

// The operator's plugin list (`config.allowedPlugins`) wins over the stored plugin states.

const owner: Actor = { type: "user", userId: "01J00000000000000000000001", role: "owner" };

let t: TestDeps;
beforeEach(async () => {
  t = await createTestDeps();
  await updateSettings(t.deps, owner, { plugins: { analytics: "off", newsletter: "on" } });
});
const limitedTo = (allowedPlugins: string[]) => ({ ...t.deps, config: { ...t.deps.config, allowedPlugins } });

describe("allowed plugins", () => {
  it("leaves out a stored plugin that is not allowed, from the cache and from the database", async () => {
    const limited = limitedTo(["analytics"]);
    expect((await getSettings(limited)).settings.plugins).toEqual({ analytics: "off" });
    await t.kv.delete(SETTINGS_CACHE_KEY);
    expect((await getSettings(limited)).settings.plugins).toEqual({ analytics: "off" });
    expect((await getSettings(t.deps)).settings.plugins).toEqual({ analytics: "off", newsletter: "on" });
  });

  it("refuses to turn on a plugin that is not allowed", async () => {
    const limited = limitedTo(["analytics"]);
    await expect(
      updateSettings(limited, owner, { plugins: { analytics: "on", newsletter: "on" } }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const on = await updateSettings(limited, owner, { plugins: { analytics: "on" } });
    expect(on.settings.plugins).toEqual({ analytics: "on" });
  });

  it("counts trial as on, and always lets a plugin be turned off", async () => {
    const none = limitedTo([]);
    await expect(updateSettings(none, owner, { plugins: { analytics: "trial" } })).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(updateSettings(none, owner, { plugins: { analytics: "off" } })).resolves.toBeDefined();
  });
});
