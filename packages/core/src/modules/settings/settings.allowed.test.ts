import type { Role } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { getSettings, SETTINGS_CACHE_KEY, setPluginOn, updateSettings } from "./settings.service.js";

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

  it("keeps the stored state of a plugin that is not allowed on every save", async () => {
    const limited = limitedTo(["analytics"]);
    await updateSettings(limited, owner, { plugins: { analytics: "on" } });
    await setPluginOn(limited, owner, "analytics", false);
    expect((await getSettings(limited)).settings.plugins).toEqual({ analytics: "off" });
    await t.kv.delete(SETTINGS_CACHE_KEY);
    expect((await getSettings(t.deps)).settings.plugins).toEqual({ analytics: "off", newsletter: "on" });
  });
});

describe("setPluginOn", () => {
  const plugins = async () => (await getSettings(t.deps)).settings.plugins;

  it("changes one plugin of the stored list, also when the cache is old", async () => {
    const old = await t.kv.get(SETTINGS_CACHE_KEY);
    await setPluginOn(t.deps, owner, "newsletter", false);
    await t.kv.put(SETTINGS_CACHE_KEY, old as string);
    await setPluginOn(t.deps, owner, "analytics", true);
    expect(await plugins()).toEqual({ analytics: "on", newsletter: "off" });
  });

  it("leaves a trial or licensed plugin as it is when it is turned on again, and renews an old cache", async () => {
    const old = await t.kv.get(SETTINGS_CACHE_KEY);
    await updateSettings(t.deps, owner, { plugins: { analytics: "trial", newsletter: "licensed" } });
    await t.kv.put(SETTINGS_CACHE_KEY, old as string);
    await setPluginOn(t.deps, owner, "analytics", true);
    await setPluginOn(t.deps, owner, "newsletter", true);
    expect(await plugins()).toEqual({ analytics: "trial", newsletter: "licensed" });
  });

  it("refuses to turn on a plugin that is not allowed", async () => {
    await expect(setPluginOn(limitedTo(["analytics"]), owner, "newsletter", true)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("is for owners and admins only, never the AI, also when nothing would change", async () => {
    const as = (role: Role): Actor => ({ ...owner, role }) as Actor;
    const ai: Actor = { type: "ai", userId: "01J00000000000000000000001", role: "owner", clientId: "client" };
    for (const actor of [as("editor"), as("author"), ai])
      await expect(setPluginOn(t.deps, actor, "newsletter", true)).rejects.toMatchObject({
        code: "forbidden",
      });
    await expect(setPluginOn(t.deps, as("admin"), "newsletter", false)).resolves.toBeDefined();
  });
});
