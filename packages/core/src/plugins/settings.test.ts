import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { auditLog } from "../db/schema/index.js";
import { getSettings, updateSettings } from "../modules/settings/settings.service.js";
import { createTestDeps } from "../testing/index.js";
import type { Parser, PluginDefinition } from "./contract.js";
import { ai, editor, owner, turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { listPlugins, matchRoute } from "./runtime.js";
import { readPluginSettings } from "./settings.js";

type Limits = { limit: number; label?: string };

/** `{ limit: 1..100 = 10, label?: text }`, no other key: a hand-written stand-in for a Zod object. */
const limits: Parser<Limits> = {
  safeParse(v) {
    const o = v as Record<string, unknown> | null;
    const keysOk =
      !!o && typeof o === "object" && Object.keys(o).every((k) => k === "limit" || k === "label");
    const limit = o?.limit ?? 10;
    if (!keysOk || typeof limit !== "number" || limit < 1 || limit > 100)
      return { success: false, error: { issues: [{ path: ["limit"], message: "1 to 100" }] } };
    return { success: true, data: { limit, ...(typeof o?.label === "string" && { label: o.label }) } };
  },
};
const FIELDS = [{ key: "limit", label: "Limit", kind: "number" as const }];

const withSettings = (id: string, extra: Partial<PluginDefinition> = {}): PluginDefinition => ({
  ...withSetup(id, (ctx) =>
    ctx.routes.public({ path: "/limit", handler: async ({ settings }) => settings(limits) }),
  ),
  settings: limits,
  settingsFields: FIELDS,
  ...extra,
});

const [setty] = createPluginRegistry([withSettings("setty")]);

async function site() {
  const t = await createTestDeps();
  await turnOn(t, "setty");
  const route = (method: string) => {
    const found = setty?.adminRoutes.find((r) => r.method === method && r.path === "/settings");
    if (!found) throw new Error(`no ${method} /settings`);
    return found;
  };
  const get = (actor = owner) => route("GET").run({ body: undefined, params: {}, deps: t.deps, actor });
  const put = (body: unknown, actor = owner) => route("PUT").run({ body, params: {}, deps: t.deps, actor });
  return { t, get, put };
}

describe("plugin settings at start", () => {
  it("refuses a schema without defaults", () => {
    const strict: Parser = { safeParse: () => ({ success: false }) };
    expect(() => createPluginRegistry([withSettings("nodef", { settings: strict })])).toThrow(/default/);
  });

  it("refuses a form without a schema, and a broken form", () => {
    const { settings: _, ...noSchema } = withSettings("noschema");
    expect(() => createPluginRegistry([noSchema])).toThrow(/settings schema/);
    const twice = [...FIELDS, ...FIELDS];
    expect(() => createPluginRegistry([withSettings("twice", { settingsFields: twice })])).toThrow(/twice/);
  });

  it("refuses a plugin route on core's settings path, and a screen named settings", () => {
    const own = withSetup("ownset", (ctx) =>
      ctx.routes.admin({
        method: "GET",
        path: "/settings",
        permission: "posts:read",
        handler: async () => 1,
      }),
    );
    expect(() => createPluginRegistry([{ ...own, settings: limits }])).toThrow(/registered twice/);
    const screen = withSetup("setscreen", (ctx) => {
      const type = ctx.contentTypes.register({
        ...{ name: "thing", label: "Things", fields: limits },
        ...{ edit: "posts:edit", publish: "posts:publish" },
      });
      ctx.screens.add({ name: "settings", label: "Settings", type, fields: FIELDS });
    });
    expect(() => createPluginRegistry([screen])).toThrow(/screen name settings/);
  });
});

describe("plugin settings service", () => {
  it("reads the defaults until saved, then the saved values", async () => {
    const { t, get, put } = await site();
    expect(await readPluginSettings(t.deps, "setty", limits)).toEqual({ limit: 10 });
    expect(await get()).toEqual({ values: { limit: 10 } });
    expect(await put({ limit: 5, label: "Five" })).toEqual({ values: { limit: 5, label: "Five" } });
    expect(await readPluginSettings(t.deps, "setty", limits)).toEqual({ limit: 5, label: "Five" });
  });

  it("keeps the other plugins' settings and writes one audit row", async () => {
    const { t, put } = await site();
    await updateSettings(t.deps, owner, { pluginSettings: { other: { on: true } } });
    await put({ limit: 7 });
    const { pluginSettings } = (await getSettings(t.deps)).settings;
    expect(pluginSettings).toEqual({ other: { on: true }, setty: { limit: 7 } });
    const rows = await t.deps.db.select().from(auditLog).where(eq(auditLog.action, "settings.update"));
    expect(rows.at(-1)?.meta).toMatchObject({ keys: ["pluginSettings"] });
  });

  it("refuses values the schema refuses, with the field, and saves nothing", async () => {
    const { t, put } = await site();
    await expect(put({ limit: 500 })).rejects.toMatchObject({
      code: "validation",
      fields: { limit: ["1 to 100"] },
    });
    await expect(put({ limit: 5, secret: "x" })).rejects.toMatchObject({ code: "validation" });
    expect((await getSettings(t.deps)).settings.pluginSettings).toEqual({});
  });

  it("gives a stored value that no longer fits as the defaults", async () => {
    const { t, get } = await site();
    await updateSettings(t.deps, owner, { pluginSettings: { setty: { limit: "many" } } });
    expect(await get()).toEqual({ values: { limit: 10 } });
  });

  it("is for owners and admins only: never an editor or the AI, not even to read", async () => {
    const { get, put } = await site();
    for (const actor of [editor, ai, { ...ai, role: "owner" as const }]) {
      await expect(get(actor)).rejects.toMatchObject({ code: "forbidden" });
      await expect(put({ limit: 5 }, actor)).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("answers like a missing path while the plugin is off", async () => {
    const { t, get, put } = await site();
    await updateSettings(t.deps, owner, { plugins: { setty: "off" } });
    await expect(get()).rejects.toMatchObject({ code: "not_found" });
    await expect(put({ limit: 5 })).rejects.toMatchObject({ code: "not_found" });
  });

  it("gives public routes the parsed settings", async () => {
    const { t, put } = await site();
    await put({ limit: 3 });
    const route = setty?.publicRoutes[0];
    const answer = await route?.run({ params: {}, query: new URLSearchParams(), deps: t.deps });
    expect(answer).toEqual({ limit: 3 });
  });

  it("lists the settings form on the Apps screen only while the plugin is on", async () => {
    const registry = setty ? [setty] : [];
    expect(listPlugins(registry, { setty: "on" })[0]?.settings).toEqual(FIELDS);
    expect(listPlugins(registry, {})[0]?.settings).toEqual([]);
  });
});

describe("core settings routes", () => {
  it("win over a plugin's own /:id route", () => {
    const [p] = createPluginRegistry([
      withSettings("idroute", {
        setup: (ctx) =>
          ctx.routes.admin({
            path: "/:id",
            method: "GET",
            permission: "settings:manage",
            handler: async () => "plugin",
          }),
      }),
    ]);
    const hit = matchRoute(p?.adminRoutes ?? [], "GET", "/settings");
    expect(hit?.params).toEqual({});
    expect(hit?.route.path).toBe("/settings");
  });
});
