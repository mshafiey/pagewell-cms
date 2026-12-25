import { describe, expect, it } from "vitest";
import { createTestDeps } from "../testing/index.js";
import type { PluginContext } from "./contract.js";
import { ai, anything, author, editor, tiny, titled, turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const page = { name: "a", label: "A", icon: "list", group: "content", script: "a.js" } as const;

describe("createPluginRegistry", () => {
  it("installs a plugin with everything it registered, namespaced by its id", () => {
    const [plugin] = createPluginRegistry([tiny("tinya")]);
    expect(plugin).toMatchObject({
      id: "tinya",
      contentTypes: [{ id: "tinya:thing", label: "Things" }],
      guides: [{ id: "tinya-howto" }],
      adminPages: [{ name: "tiny", label: "Tiny", script: "tiny.js" }],
    });
    expect(plugin?.adminRoutes.map((r) => `${r.method} ${r.path}`)).toEqual([
      "GET /settings",
      "PUT /settings",
      "GET /things/:id",
      "POST /things",
    ]);
    expect(plugin?.publicRoutes.map((r) => r.path)).toEqual(["/things"]);
    expect(plugin?.mcpTools.map((t) => t.name)).toEqual(["tinya_draft_thing"]);
    expect(plugin?.hooks).toHaveLength(1);
  });

  it("refuses a bad manifest, a wrong core version and a repeated id", () => {
    expect(() => createPluginRegistry([{ ...tiny("ok"), id: "Bad_Id" }])).toThrow(/manifest/);
    expect(() => createPluginRegistry([{ ...tiny("ok"), version: "1.0" }])).toThrow(/manifest/);
    expect(() => createPluginRegistry([{ ...tiny("ok"), requires: ">=1.0.0" }])).toThrow(/manifest/);
    expect(() => createPluginRegistry([{ ...tiny("ok"), requires: "^2.0.0" }])).toThrow(/needs core/);
    const bare = (id: string) => withSetup(id, () => {});
    expect(() => createPluginRegistry([bare("twice"), bare("twice")])).toThrow(/clashes/);
  });

  it("refuses two plugins whose prefixes could name the same thing", () => {
    const bare = (id: string) => withSetup(id, () => {});
    expect(() => createPluginRegistry([bare("news"), bare("news-x")])).toThrow(/clashes/);
    expect(() => createPluginRegistry([bare("mail-out"), bare("mail")])).toThrow(/clashes/);
    expect(createPluginRegistry([bare("new"), bare("newsroom")])).toHaveLength(2);
  });

  it("refuses permissions outside the plugin's prefix", () => {
    const bad = { ...tiny("mine"), permissions: [{ permission: "other:read", roles: [] }] };
    expect(() => createPluginRegistry([bad])).toThrow(/must start with mine/);
    const core = { ...tiny("posts"), permissions: [{ permission: "posts:approve", roles: [] }] };
    expect(() => createPluginRegistry([core])).toThrow(/core resource/);
  });

  it("refuses bad routes, unknown permissions, bad names and repeats", () => {
    const route = { method: "GET" as const, permission: "posts:read", handler: async () => null };
    const type = { name: "x", label: "X", fields: anything, edit: "posts:edit", publish: "posts:publish" };
    const cases: [string, (ctx: PluginContext) => void, RegExp][] = [
      ["r1", (ctx) => ctx.routes.admin({ ...route, path: "/a/*" }), /invalid route/],
      ["r2", (ctx) => ctx.routes.admin({ ...route, path: "a" }), /invalid route/],
      ["r3", (ctx) => ctx.routes.admin({ ...route, path: "/a", method: "PATCH" as "GET" }), /invalid route/],
      [
        "r4",
        (ctx) => ctx.routes.admin({ ...route, path: "/a", permission: "r4:typo" }),
        /unknown permission/,
      ],
      ["r5", (ctx) => ctx.routes.admin({ ...route, path: "/a", input: titled }), /GET route has no body/],
      [
        "r6",
        (ctx) => {
          ctx.routes.public({ path: "/a", handler: async () => null });
          ctx.routes.public({ path: "/a", handler: async () => null });
        },
        /registered twice/,
      ],
      ["r7", (ctx) => ctx.contentTypes.register({ ...type, name: "Bad Name" }), /invalid content type name/],
      ["r8", (ctx) => ctx.contentTypes.register({ ...type, label: " " }), /invalid content type label/],
      ["r9", (ctx) => ctx.contentTypes.register({ ...type, publish: "posts:edit" }), /must not be AI-safe/],
      ["r10", (ctx) => ctx.admin.page({ ...page, script: "../x.js" }), /invalid admin page/],
      ["r12", (ctx) => ctx.admin.page({ ...page, script: "https://x.example/x.js" }), /invalid admin page/],
      ["r13", (ctx) => ctx.admin.page({ ...page, name: "settings" }), /is taken/],
      [
        "r14",
        (ctx) => {
          ctx.admin.page(page);
          ctx.admin.page(page);
        },
        /registered twice/,
      ],
      ["r11", (ctx) => ctx.guides.add({ id: "other-guide", title: "T", when: "W", text: "T" }), /must start/],
    ];
    for (const [id, setup, error] of cases) {
      expect(() => createPluginRegistry([withSetup(id, setup)])).toThrow(error);
    }
  });

  it("refuses an MCP tool whose permission is not AI-safe (drafts only)", () => {
    const unsafe = withSetup("unsafe", (ctx) =>
      ctx.mcp.tool({
        name: "go_live",
        description: "Publishes",
        input: anything,
        permission: "posts:publish",
        handler: async () => null,
      }),
    );
    expect(() => createPluginRegistry([unsafe])).toThrow(/not AI-safe/);
  });

  it("closes the context when setup returns", () => {
    let kept: PluginContext | undefined;
    createPluginRegistry([
      withSetup("late", (ctx) => {
        kept = ctx;
      }),
    ]);
    expect(() => kept?.hooks.on("content:afterChange", () => {})).toThrow(/only inside setup/);
    expect(() => kept?.routes.public({ path: "/x", handler: async () => null })).toThrow(/only inside setup/);
  });
});

describe("guards the registry wraps around plugin code", () => {
  const [plugin] = createPluginRegistry([tiny("guarded")]);
  const [getRoute, postRoute] = plugin?.adminRoutes.filter((r) => r.path !== "/settings") ?? [];
  const tool = plugin?.mcpTools[0];

  it("an off plugin's routes answer not found and its tools refuse", async () => {
    const { deps } = await createTestDeps();
    const call = { body: undefined, params: { id: "7" }, deps, actor: editor };
    await expect(getRoute?.run(call)).rejects.toMatchObject({ code: "not_found" });
    await expect(
      plugin?.publicRoutes[0]?.run({ params: {}, query: new URLSearchParams(), deps }),
    ).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(tool?.handler({ title: "Hi" }, { deps, actor: ai })).rejects.toThrow(/is off/);
  });

  it("checks the route permission, then parses the body", async () => {
    const t = await createTestDeps();
    await turnOn(t, "guarded");
    const call = { body: { title: "Hi" }, params: { id: "7" }, deps: t.deps, actor: editor };
    expect(await getRoute?.run(call)).toEqual({ id: "7" });
    expect(await postRoute?.run(call)).toEqual({ made: "Hi" });
    await expect(getRoute?.run({ ...call, actor: author })).rejects.toMatchObject({ code: "forbidden" });
    await expect(postRoute?.run({ ...call, body: { title: 5 } })).rejects.toMatchObject({
      code: "validation",
      fields: { title: ["Required"] },
    });
  });

  it("checks the tool permission and parses the tool input", async () => {
    const t = await createTestDeps();
    await turnOn(t, "guarded");
    const call = { deps: t.deps, actor: ai };
    expect(await tool?.handler({ title: "Hi" }, call)).toEqual({ made: "Hi" });
    await expect(tool?.handler({ title: 5 }, call)).rejects.toMatchObject({ code: "validation" });
    await expect(tool?.handler({ title: "Hi" }, { ...call, actor: author })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});
