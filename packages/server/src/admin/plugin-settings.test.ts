import { createPluginRegistry, definePlugin, type Parser } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import {
  clientFor,
  connectAiApp,
  createTestPlatform,
  sessionCookieOf,
  setUpOwner,
} from "../server.test-utils.js";

const MARK = "Shown-to-owners-only";

/** `{ label: text = "" }`, no other key: a hand-written stand-in for a Zod object with a default. */
const labelled: Parser<{ label: string }> = {
  safeParse(v) {
    const o = (v ?? {}) as Record<string, unknown>;
    const label = o.label ?? "";
    const ok = typeof label === "string" && label.length <= 40 && Object.keys(o).every((k) => k === "label");
    return ok
      ? { success: true, data: { label } }
      : { success: false, error: { issues: [{ path: ["label"], message: "Up to 40 letters" }] } };
  },
};

const demo = definePlugin({
  id: "demo",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Demo", what: "A demo app.", adds: "a label.", icon: "grid" },
  permissions: [],
  settings: labelled,
  settingsFields: [{ key: "label", label: "Label", kind: "text" }],
  setup() {},
});
const server = createServer({ plugins: createPluginRegistry([demo]) });
const PATH = "/api/admin/plugins/demo/settings";

async function site() {
  const platform = await createTestPlatform();
  const call = clientFor(server, platform);
  const { cookie } = await setUpOwner(call, platform);
  const turn = (state: "on" | "off") =>
    call("PUT", "/api/admin/settings", { cookie, body: { plugins: { demo: state } } });
  const save = (body: unknown, as = cookie) => call("PUT", PATH, { cookie: as, body });
  return { platform, call, cookie, turn, save };
}

/** A signed-in editor: invited by the owner, with a password set. */
async function editorCookie(s: Awaited<ReturnType<typeof site>>): Promise<string> {
  const body = { username: "editor", displayName: "Editor", role: "editor" };
  const res = await s.call("POST", "/api/admin/users", { cookie: s.cookie, body });
  const { invite } = (await res.json()) as { invite: { url: string } };
  const token = new URL(invite.url).hash.replace("#token=", "");
  const password = "a long editor password for tests";
  const set = await s.call("POST", "/api/admin/auth/password/set", { body: { token, password } });
  return sessionCookieOf(set) as string;
}

describe("plugin settings in the server", () => {
  it("saves and reads a plugin's settings for the owner, checked by its schema", async () => {
    const { call, cookie, turn, save } = await site();
    await turn("on");
    expect(await (await call("GET", PATH, { cookie })).json()).toEqual({ values: { label: "" } });
    expect((await save({ label: MARK })).status).toBe(200);
    expect(await (await call("GET", PATH, { cookie })).json()).toEqual({ values: { label: MARK } });
    const refused = await save({ label: "x".repeat(41) });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: { fields: { label: ["Up to 40 letters"] } } });
  });

  it("needs a session, this site's origin and settings:manage", async () => {
    const s = await site();
    await s.turn("on");
    expect((await s.call("GET", PATH)).status).toBe(401);
    expect(
      (await s.call("PUT", PATH, { cookie: s.cookie, origin: "https://evil.example", body: {} })).status,
    ).toBe(403);
    const editor = await editorCookie(s);
    const apps = async (cookie: string) => (await s.call("GET", "/api/admin/plugins", { cookie })).json();
    expect(await apps(s.cookie)).toMatchObject({ items: [{ id: "demo", settings: [{ key: "label" }] }] });
    expect(await apps(editor)).toMatchObject({ items: [{ id: "demo", settings: [] }] });
    expect((await s.call("GET", PATH, { cookie: editor })).status).toBe(403);
    expect((await s.save({ label: "no" }, editor)).status).toBe(403);
  });

  it("is a 404 while the plugin is off", async () => {
    const { call, cookie, turn, save } = await site();
    expect((await call("GET", PATH, { cookie })).status).toBe(404);
    expect((await save({ label: "a" })).status).toBe(404);
    await turn("on");
    await turn("off");
    expect((await save({ label: "a" })).status).toBe(404);
  });

  it("audits every save, also a refused one", async () => {
    const { call, cookie, turn, save } = await site();
    await turn("on");
    await save({ label: 1 });
    await save({ label: "ok" });
    const audit = (await (await call("GET", "/api/admin/audit", { cookie })).json()) as {
      items: { action: string; meta: Record<string, unknown> }[];
    };
    const requests = audit.items.filter((row) => row.action === "plugin.request").map((row) => row.meta);
    expect(requests).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ plugin: "demo", method: "PUT", route: "/settings", ok: false }),
        expect.objectContaining({ plugin: "demo", method: "PUT", route: "/settings", ok: true }),
      ]),
    );
    expect(audit.items.some((row) => row.action === "settings.update")).toBe(true);
  });

  it("keeps plugin settings out of the general settings answer", async () => {
    const { call, cookie, turn, save } = await site();
    await turn("on");
    await save({ label: MARK });
    const general = await (await call("GET", "/api/admin/settings", { cookie })).text();
    expect(general).not.toContain(MARK);
    expect(general).not.toContain("pluginSettings");
  });

  it("gives the AI no settings tool and no way to read or change them", async () => {
    const s = await site();
    await s.turn("on");
    await s.save({ label: MARK });
    const token = await connectAiApp(s.call, s.cookie);
    const headers = { authorization: `Bearer ${token}` };
    const body = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
    const tools = await (await s.call("POST", "/mcp", { origin: null, headers, body })).text();
    expect(tools).not.toMatch(/settings/i);
    // The AI's token opens MCP only, never the admin API.
    expect((await s.call("GET", PATH, { origin: null, headers })).status).toBe(401);
    expect((await s.call("PUT", PATH, { headers, body: { label: "ai" } })).status).toBe(401);
  });
});

describe("turning a plugin on or off", () => {
  const status = async (s: Awaited<ReturnType<typeof site>>) =>
    ((await (await s.call("GET", "/api/admin/plugins", { cookie: s.cookie })).json()) as PluginList).items[0];
  type PluginList = { items: { status: string }[] };
  const PLUGIN = "/api/admin/plugins/demo";

  it("works for the owner, for this one plugin", async () => {
    const s = await site();
    expect((await s.call("PUT", PLUGIN, { cookie: s.cookie, body: { on: true } })).status).toBe(204);
    expect(await status(s)).toMatchObject({ status: "on" });
    expect((await s.call("PUT", PLUGIN, { cookie: s.cookie, body: { on: false } })).status).toBe(204);
    expect(await status(s)).toMatchObject({ status: "off" });
  });

  it("refuses an editor, a request without a session, a wrong body and an unknown plugin", async () => {
    const s = await site();
    const body = { on: true };
    expect((await s.call("PUT", PLUGIN, { cookie: await editorCookie(s), body })).status).toBe(403);
    expect((await s.call("PUT", PLUGIN, { body })).status).toBe(401);
    expect((await s.call("PUT", PLUGIN, { cookie: s.cookie, body: { on: "yes" } })).status).toBe(400);
    expect((await s.call("PUT", "/api/admin/plugins/other", { cookie: s.cookie, body })).status).toBe(404);
    expect(await status(s)).toMatchObject({ status: "off" });
  });

  it("never meets a plugin's own route, also one that takes any path", async () => {
    const own = definePlugin({
      ...{ id: "own", version: "1.0.0", requires: "^0.1.0", plan: "free" },
      about: { name: "Own", what: "A demo app.", adds: "a route.", icon: "grid" },
      permissions: [{ permission: "own:edit", roles: ["owner"] }],
      setup(ctx) {
        const handler = async ({ params }: { params: Record<string, string> }) => params;
        ctx.routes.admin({ method: "PUT", path: "/:any", permission: "own:edit", handler });
      },
    });
    const platform = await createTestPlatform();
    const call = clientFor(createServer({ plugins: createPluginRegistry([own]) }), platform);
    const { cookie } = await setUpOwner(call, platform);
    expect((await call("PUT", "/api/admin/plugins/own", { cookie, body: { on: true } })).status).toBe(204);
    const answer = await call("PUT", "/api/admin/plugins/own/status", { cookie, body: { on: false } });
    expect(await answer.json()).toEqual({ any: "status" });
  });
});
