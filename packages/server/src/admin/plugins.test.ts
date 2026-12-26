import { createPluginRegistry, definePlugin, publishItem, saveItemDraft } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import { clientFor, connectAiApp, createTestPlatform, setUpOwner } from "../server.test-utils.js";

type Note = { locale: "en"; slug: string; title: string };
const noteInput = {
  safeParse(v: unknown) {
    const n = v as Partial<Note> | null;
    return n?.locale === "en" && typeof n.slug === "string" && typeof n.title === "string"
      ? { success: true as const, data: n as Note }
      : { success: false as const };
  },
};
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as { title?: unknown } | null)?.title === "string"
      ? { success: true as const, data: v as { title: string } }
      : { success: false as const },
};

const demo = definePlugin({
  id: "demo",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Demo", what: "A demo app.", adds: "notes.", icon: "grid" },
  permissions: [
    { permission: "demo:edit_draft", roles: ["owner", "editor", "ai_assistant"] },
    { permission: "demo:publish", roles: ["owner", "editor"] },
  ],
  setup(ctx) {
    const note = ctx.contentTypes.register({
      name: "note",
      label: "Notes",
      fields,
      edit: "demo:edit_draft",
      publish: "demo:publish",
    });
    ctx.routes.public({
      path: "/notes",
      handler: async ({ read }) => ({ items: await read.items(note, "en") }),
    });
    ctx.routes.admin({
      method: "POST",
      path: "/notes/:id/publish",
      permission: "demo:publish",
      handler: ({ params, deps, actor }) => publishItem(deps, actor, note, params.id ?? ""),
    });
    ctx.mcp.tool({
      name: "create_note_draft",
      description: "Drafts a note.",
      input: noteInput,
      permission: "demo:edit_draft",
      handler: ({ locale, slug, title }: Note, { deps, actor }) =>
        saveItemDraft(deps, actor, note, { locale, slug, data: { title } }),
    });
    const page = { icon: "note", group: "content", script: "main.js" } as const;
    ctx.admin.page({ ...page, name: "notes", label: "Notes" });
    ctx.admin.counter({
      ...{ name: "waiting", one: "note to check", many: "notes to check", page: "notes" },
      permission: "demo:publish",
      count: () => 2,
    });
    ctx.guides.add({ id: "demo-notes", title: "Notes", when: "Before a note.", text: "Keep it short." });
  },
});
const server = createServer({ plugins: createPluginRegistry([demo]) });

async function site() {
  const platform = await createTestPlatform();
  const call = clientFor(server, platform);
  const owner = await setUpOwner(call, platform);
  const token = await connectAiApp(call, owner.cookie);
  const cookie = owner.cookie;
  const turnOn = () => call("PUT", "/api/admin/settings", { cookie, body: { plugins: { demo: "on" } } });
  const mcp = async (method: string) => {
    const res = await call("POST", "/mcp", {
      origin: null,
      headers: { authorization: `Bearer ${token}` },
      body: { jsonrpc: "2.0", id: 1, method, params: {} },
    });
    return JSON.stringify(((await res.json()) as { result: unknown }).result);
  };
  const rpc = async (name: string, args: unknown) => {
    const res = await call("POST", "/mcp", {
      origin: null,
      headers: {
        authorization: `Bearer ${token}`,
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": "tools/call",
        "mcp-name": name,
      },
      body: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } },
      },
    });
    const { result } = (await res.json()) as { result: { isError?: boolean; content: { text: string }[] } };
    return { isError: result.isError ?? false, text: result.content[0]?.text ?? "" };
  };
  const visit = async (path: string) => call("GET", `/api/public/plugins/demo${path}`, { origin: null });
  return { call, cookie, turnOn, rpc, mcp, visit };
}

describe("plugins in the server", () => {
  it("an installed plugin is off: listed, but no routes, tools or reads", async () => {
    const { call, cookie, rpc, visit } = await site();
    const list = await call("GET", "/api/admin/plugins", { cookie });
    expect(await list.json()).toMatchObject({ items: [{ id: "demo", status: "off", admin: [] }] });
    expect((await call("POST", "/api/admin/plugins/demo/notes/x/publish", { cookie })).status).toBe(404);
    expect((await visit("/notes")).status).toBe(404);
    expect(await rpc("demo_create_note_draft", { locale: "en", slug: "a", title: "A" })).toMatchObject({
      isError: true,
      text: expect.stringMatching(/Unknown tool/),
    });
  });

  it("shows the numbers of the apps that are on to a signed-in person", async () => {
    const { call, cookie, turnOn } = await site();
    const waiting = async () => (await call("GET", "/api/admin/plugins/waiting", { cookie })).json();
    expect((await call("GET", "/api/admin/plugins/waiting")).status).toBe(401);
    expect(await waiting()).toEqual({ items: [] });
    await turnOn();
    expect(await waiting()).toEqual({
      items: [{ path: "/apps/demo/notes", icon: "note", text: "2 notes to check" }],
    });
  });

  it("the AI drafts through MCP, a person publishes, visitors read the live copy", async () => {
    const { call, cookie, turnOn, rpc, visit } = await site();
    expect((await turnOn()).status).toBe(200);
    const made = await rpc("demo_create_note_draft", { locale: "en", slug: "first", title: "Hello" });
    expect(made.isError).toBe(false);
    const { id } = JSON.parse(made.text) as { id: string };
    expect(await (await visit("/notes")).json()).toEqual({ items: [] });
    const published = await call("POST", `/api/admin/plugins/demo/notes/${id}/publish`, { cookie });
    expect(published.status).toBe(200);
    const live = await visit("/notes");
    expect(live.headers.get("cache-control")).toContain("max-age");
    expect(await live.json()).toMatchObject({ items: [{ slug: "first", data: { title: "Hello" } }] });
  });

  it("keeps the admin locks on plugin routes: session, origin, method, unknown paths", async () => {
    const { call, cookie, turnOn } = await site();
    await turnOn();
    expect((await call("POST", "/api/admin/plugins/demo/notes/x/publish")).status).toBe(401);
    const foreign = await call("POST", "/api/admin/plugins/demo/notes/x/publish", {
      cookie,
      origin: "https://evil.example",
    });
    expect(foreign.status).toBe(403);
    expect((await call("GET", "/api/admin/plugins/demo/notes/x/publish", { cookie })).status).toBe(404);
    expect((await call("POST", "/api/admin/plugins/other/x", { cookie })).status).toBe(404);
  });

  it("lists an off plugin's MCP tools and guides to the AI only once it is on", async () => {
    const { turnOn, mcp } = await site();
    expect(await mcp("tools/list")).not.toContain("demo_create_note_draft");
    expect(await mcp("resources/list")).not.toContain("demo-notes");
    await turnOn();
    expect(await mcp("tools/list")).toContain("demo_create_note_draft");
    expect(await mcp("resources/list")).toContain("demo-notes");
  });

  it("serves a plugin only under its own raw path, never an encoded or shifted one", async () => {
    const { call, cookie, turnOn } = await site();
    await turnOn();
    expect((await call("POST", "/api/admin/plugins/de%6Do/notes/x/publish", { cookie })).status).toBe(404);
    expect((await call("GET", "/api/public/plugins/de%6Do/notes", { origin: null })).status).toBe(404);
    expect((await call("GET", "/api/public/plugins/demo/notes", { origin: null })).status).toBe(200);
  });

  it("writes every plugin write to the audit log, also a refused one", async () => {
    const { call, cookie, turnOn } = await site();
    await turnOn();
    expect((await call("POST", "/api/admin/plugins/demo/notes/none/publish", { cookie })).status).toBe(404);
    const audit = await call("GET", "/api/admin/audit", { cookie });
    const { items } = (await audit.json()) as {
      items: { action: string; targetId: string; meta: unknown }[];
    };
    expect(items.find((row) => row.action === "plugin.request")).toMatchObject({
      targetId: "demo",
      meta: { plugin: "demo", method: "POST", route: "/notes/:id/publish", ok: false },
    });
  });

  it("visitors can only read plugin routes", async () => {
    const { call, turnOn } = await site();
    await turnOn();
    expect((await call("POST", "/api/public/plugins/demo/notes", { origin: null })).status).toBe(405);
    expect((await call("GET", "/api/public/plugins/demo/nothing", { origin: null })).status).toBe(404);
  });
});
