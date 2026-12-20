import { createPluginRegistry, definePlugin, listFormEntries, migratePlugins } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { testSite } from "./public.test-utils.js";

type Tip = { text: string };
// A hand-written schema: the server package has no zod.
const fields = {
  safeParse: (v: unknown) => {
    const text = (v as Partial<Tip> | null)?.text;
    return typeof text === "string" && text.trim() !== "" && Object.keys(v as object).length === 1
      ? { success: true as const, data: { text } }
      : { success: false as const, error: { issues: [{ path: ["text"], message: "Required" }] } };
  },
};

const tips = definePlugin({
  id: "tips",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Tips", what: "Visitors send tips.", adds: "a tip form.", icon: "grid" },
  permissions: [{ permission: "tips:read", roles: ["owner"] }],
  migrations: [
    {
      id: "0001_inbox",
      sql: `CREATE TABLE tips_inbox (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
        created_at TEXT NOT NULL);`,
    },
  ],
  setup(ctx) {
    const tip = ctx.forms.public({ name: "tip", fields, table: "tips_inbox", maxBytes: 1024 });
    ctx.routes.admin({
      method: "GET",
      path: "/tips",
      permission: "tips:read",
      handler: async ({ deps }) => ({ items: await listFormEntries(deps, tip) }),
    });
  },
});
const plugins = createPluginRegistry([tips]);
const PATH = "/api/public/plugins/tips/forms/tip";
const tip = { fields: { text: "Something happened" }, captchaToken: "pass" };

async function site(on = true) {
  const s = await testSite(["en"], { plugins });
  await migratePlugins(s.platform.db, plugins);
  if (on) await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { tips: "on" } } });
  const inbox = async () => {
    const res = await s.call("GET", "/api/admin/plugins/tips/tips", { cookie: s.cookie });
    return ((await res.json()) as { items: { data: Tip }[] }).items;
  };
  const stored = async () => (await inbox()).length;
  return { ...s, inbox, stored };
}

describe("public site: plugin visitor forms", () => {
  it("takes a tip from this site with a solved captcha and stores it in the plugin's table", async () => {
    const s = await site();
    const res = await s.call("POST", PATH, { body: tip, clientIp: "198.51.100.7" });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(s.platform.captcha.calls.at(-1)).toMatchObject({ ip: "198.51.100.7" });
    expect((await s.inbox()).map((e) => e.data)).toEqual([tip.fields]);
  });

  it("refuses another site, a failed captcha, bad fields and a body over the form's cap", async () => {
    const s = await site();
    expect((await s.call("POST", PATH, { body: tip, origin: "https://evil.example" })).status).toBe(403);
    expect((await s.call("POST", PATH, { body: { ...tip, captchaToken: "fail" } })).status).toBe(400);
    expect((await s.call("POST", PATH, { body: { ...tip, fields: { text: "" } } })).status).toBe(400);
    const big = { ...tip, fields: { text: "x".repeat(1100) } };
    expect((await s.call("POST", PATH, { body: big })).status).toBe(413);
    expect(await s.stored()).toBe(0);
  });

  it("limits one sender to five tips an hour", async () => {
    const s = await site();
    for (let i = 0; i < 5; i++) expect((await s.call("POST", PATH, { body: tip })).status).toBe(201);
    expect((await s.call("POST", PATH, { body: tip })).status).toBe(429);
  });

  it("is a 404 while the plugin is off, and for a form it does not have", async () => {
    const s = await site(false);
    expect((await s.call("POST", PATH, { body: tip })).status).toBe(404);
    const on = await site();
    expect((await on.call("POST", "/api/public/plugins/tips/forms/other", { body: tip })).status).toBe(404);
    expect((await on.call("POST", "/api/public/plugins/tips/other", { body: tip })).status).toBe(405);
  });
});

// A form switched by a setting, with its own hourly limit (ADR 0043).
const switches = {
  safeParse: (v: unknown) => {
    const formOn = (v as { formOn?: unknown } | null)?.formOn ?? false;
    return typeof formOn === "boolean"
      ? { success: true as const, data: { formOn } }
      : { success: false as const, error: { issues: [{ path: ["formOn"], message: "Yes or no" }] } };
  },
};
const asks = definePlugin({
  ...tips,
  id: "asks",
  about: { ...tips.about, name: "Asks" },
  permissions: [],
  migrations: [
    {
      id: "0001_inbox",
      sql: `CREATE TABLE asks_inbox (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
        created_at TEXT NOT NULL);`,
    },
  ],
  settings: switches,
  setup(ctx) {
    ctx.forms.public({ name: "ask", fields, table: "asks_inbox", enabledBy: "formOn", perHour: 3 });
  },
});
const askPlugins = createPluginRegistry([asks]);
const ASK = "/api/public/plugins/asks/forms/ask";

async function askSite() {
  const s = await testSite(["en"], { plugins: askPlugins });
  await migratePlugins(s.platform.db, askPlugins);
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { asks: "on" } } });
  const setFormOn = (formOn: boolean) =>
    s.call("PUT", "/api/admin/plugins/asks/settings", { cookie: s.cookie, body: { formOn } });
  return { ...s, setFormOn };
}

describe("public site: a plugin form with a switch and its own limit", () => {
  it("is a 404 without a captcha check while its setting is off, and opens when the owner turns it on", async () => {
    const s = await askSite();
    const asked = s.platform.captcha.calls.length;
    expect((await s.call("POST", ASK, { body: tip })).status).toBe(404);
    expect(s.platform.captcha.calls.length).toBe(asked);
    expect((await s.setFormOn(true)).status).toBe(200);
    expect((await s.call("POST", ASK, { body: tip })).status).toBe(201);
  });

  it("refuses the fourth entry an hour from one sender at perHour 3, but not another sender", async () => {
    const s = await askSite();
    await s.setFormOn(true);
    for (let i = 0; i < 3; i++) expect((await s.call("POST", ASK, { body: tip })).status).toBe(201);
    expect((await s.call("POST", ASK, { body: tip })).status).toBe(429);
    expect((await s.call("POST", ASK, { body: tip, clientIp: "203.0.113.9" })).status).toBe(201);
  });
});

describe("public site: a closed plugin form", () => {
  it("is a 404 for bad JSON and for a body over any cap, like a form that does not exist", async () => {
    const s = await askSite();
    const raw = (text: string) =>
      s.call("POST", ASK, {
        body: new TextEncoder().encode(text).buffer as ArrayBuffer,
        headers: { "content-type": "application/json" },
      });
    expect((await raw("{not json")).status).toBe(404);
    expect((await raw(`{"x":"${"y".repeat(20_000)}"}`)).status).toBe(404);
    await s.setFormOn(true);
    expect((await raw("{not json")).status).toBe(400);
    expect((await raw(`{"x":"${"y".repeat(20_000)}"}`)).status).toBe(413);
  });
});
