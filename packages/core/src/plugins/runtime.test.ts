import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDeps } from "../testing/index.js";
import { ai, anything, editor, tiny, turnOn, USER, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { attachPluginHooks, listPlugins, matchPath, matchRoute, PLUGIN_HOOK_TIMEOUT_MS } from "./runtime.js";

const change = { type: "post" as const, id: "p1", by: USER };

describe("plugin hooks", () => {
  afterEach(() => vi.useRealTimers());
  const seen: string[] = [];
  const registry = createPluginRegistry([tiny("hooked", seen)]);

  it("run only while the plugin is on", async () => {
    const t = await createTestDeps();
    attachPluginHooks(registry, t.deps);
    await t.deps.hooks.emit("content:afterChange", change);
    expect(seen).toEqual([]);
    await turnOn(t, "hooked");
    const next = await createTestDeps();
    await turnOn(next, "hooked");
    attachPluginHooks(registry, next.deps);
    await next.deps.hooks.emit("content:afterChange", change);
    expect(seen).toEqual(["p1"]);
  });

  it("read the on/off state only when an event fires", async () => {
    const t = await createTestDeps();
    attachPluginHooks(registry, t.deps);
    expect(t.queries).toEqual([]);
  });

  it("give up on a handler that hangs, so a save is not held", async () => {
    const hung = withSetup("hung", (ctx) => ctx.hooks.on("content:afterChange", () => new Promise(() => {})));
    const t = await createTestDeps();
    await turnOn(t, "hung");
    attachPluginHooks(createPluginRegistry([hung]), t.deps);
    vi.useFakeTimers();
    const done = t.deps.hooks.emit("content:afterChange", change);
    await vi.advanceTimersByTimeAsync(PLUGIN_HOOK_TIMEOUT_MS);
    expect(await done).toEqual({ failed: 1 });
  });
});

describe("what plugin code gets", () => {
  it("never the server secret: hooks, admin routes, public routes and MCP tools get non-secret config", async () => {
    const configs: object[] = [];
    const keep = async (deps: { config: object }) => void configs.push(deps.config);
    const spy = withSetup("spy", (ctx) => {
      ctx.hooks.on("content:afterChange", (_, deps) => keep(deps));
      ctx.routes.admin({
        method: "GET",
        path: "/a",
        permission: "posts:read",
        handler: ({ deps }) => keep(deps),
      });
      ctx.routes.public({ path: "/p", handler: ({ deps }) => keep(deps).then(() => []) });
      ctx.mcp.tool({
        name: "t",
        description: "T.",
        input: anything,
        permission: "posts:read",
        handler: (_, { deps }) => keep(deps),
      });
    });
    const registry = createPluginRegistry([spy]);
    const t = await createTestDeps();
    await turnOn(t, "spy");
    attachPluginHooks(registry, t.deps);
    await t.deps.hooks.emit("content:afterChange", change);
    for (const plugin of registry) {
      // Core's own settings routes are people-only and give plugin code nothing.
      for (const r of plugin.adminRoutes.filter((r) => r.path !== "/settings"))
        await r.run({ body: undefined, params: {}, deps: t.deps, actor: editor });
      for (const r of plugin.publicRoutes)
        await r.run({ params: {}, query: new URLSearchParams(), deps: t.deps });
      for (const tool of plugin.mcpTools) await tool.handler({}, { deps: t.deps, actor: ai });
    }
    expect(configs).toHaveLength(4);
    for (const config of configs) expect(Object.keys(config).sort()).toEqual(["adminOrigin", "env"]);
  });
});

describe("listPlugins", () => {
  const registry = createPluginRegistry([tiny("lista"), tiny("listb")]);

  it("shows every installed plugin; only an on plugin shows its admin pages", () => {
    expect(listPlugins(registry, { listb: "on" })).toMatchObject([
      { id: "lista", status: "off", admin: [] },
      { id: "listb", status: "on", admin: [{ label: "Tiny" }], about: { name: "Tiny" } },
    ]);
  });
});

describe("route matching", () => {
  it("matches plain segments and decodes params", () => {
    expect(matchPath("/things/:id", "/things/a%20b")).toEqual({ id: "a b" });
    expect(matchPath("/things/:id", "/things")).toBeNull();
    expect(matchPath("/things/:id", "/things/")).toBeNull();
    expect(matchPath("/things/:id", "/other/1")).toBeNull();
    expect(matchPath("/things/:id", "/things/%E0%A4%A")).toBeNull();
  });

  it("picks the route with the same method", () => {
    const routes = [
      { method: "GET", path: "/a" },
      { method: "POST", path: "/a" },
    ];
    expect(matchRoute(routes, "POST", "/a")?.route).toBe(routes[1]);
    expect(matchRoute(routes, "PUT", "/a")).toBeNull();
  });
});
