import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { updateSettings } from "../modules/settings/settings.service.js";
import { createTestDeps, type TestDeps } from "../testing/index.js";
import type { FormStore, Parser, PluginDefinition, PluginPublicForm } from "./contract.js";
import { listFormEntries } from "./forms.js";
import { migratePlugins } from "./migrations.js";
import { owner, titled, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

// A form's own switch and hourly limit (ADR 0043).

type Switches = { formOn: boolean; label: string };

/** `{ formOn: boolean = false, label: text = "" }`: a hand-written stand-in for a Zod object. */
const switches: Parser<Switches> = {
  safeParse(v) {
    const o = (v ?? {}) as Record<string, unknown>;
    const formOn = o.formOn ?? false;
    const label = o.label ?? "";
    if (typeof formOn !== "boolean" || typeof label !== "string")
      return { success: false, error: { issues: [{ path: ["formOn"], message: "Yes or no" }] } };
    return { success: true, data: { formOn, label } };
  },
};

const TABLE = (id: string) => `CREATE TABLE ${id}_inbox (id TEXT PRIMARY KEY, data TEXT NOT NULL,
  ip_hash TEXT NOT NULL, created_at TEXT NOT NULL);`;

/** What each plugin's `forms.public` returned, by plugin id. */
const stores = new Map<string, FormStore>();

function switchPlugin(id: string, form: Partial<PluginPublicForm<unknown>> = {}): PluginDefinition {
  return {
    ...withSetup(id, (ctx) => {
      stores.set(id, ctx.forms.public({ name: "note", fields: titled, table: `${id}_inbox`, ...form }));
    }),
    migrations: [{ id: "0001_inbox", sql: TABLE(id) }],
    settings: switches,
  };
}

const registry = createPluginRegistry([
  switchPlugin("switchy", { enabledBy: "formOn" }),
  switchPlugin("slowy", { perHour: 3 }),
]);
const [switchy, slowy] = registry;
const body = (title: string) => ({ fields: { title }, captchaToken: "x" });
const sendTo =
  (plugin: typeof switchy) =>
  (t: TestDeps, title: string, ip = "198.51.100.7") =>
    plugin?.publicForms[0]?.submit({
      readBody: async () => ({ json: body(title), files: [] }),
      deps: t.deps,
      storage: t.storage,
      human: async () => ({ ip }),
    });
const rows = async (t: TestDeps, table: string) =>
  (await t.deps.db.all<{ n: number }>(sql`SELECT count(*) AS n FROM ${sql.identifier(table)}`))[0]?.n;

async function site(formOn: boolean) {
  const t = await createTestDeps();
  await migratePlugins(t.deps.db, registry);
  await setFormOn(t, formOn);
  return t;
}

const setFormOn = (t: TestDeps, formOn: boolean) =>
  updateSettings(t.deps, owner, {
    plugins: { switchy: "on", slowy: "on" },
    pluginSettings: { switchy: { formOn } },
  });

describe("a form switched by a plugin setting", () => {
  it("is a 404 while the setting is off, and stores nothing", async () => {
    const t = await site(false);
    await expect(sendTo(switchy)(t, "Hi")).rejects.toMatchObject({ code: "not_found" });
    expect(await rows(t, "switchy_inbox")).toBe(0);
  });

  it("takes entries while the setting is on", async () => {
    const t = await site(true);
    await sendTo(switchy)(t, "Hi");
    expect(await rows(t, "switchy_inbox")).toBe(1);
  });

  it("follows a change of the setting without a restart", async () => {
    const t = await site(true);
    await sendTo(switchy)(t, "first");
    await setFormOn(t, false);
    await expect(sendTo(switchy)(t, "second")).rejects.toMatchObject({ code: "not_found" });
    await setFormOn(t, true);
    await sendTo(switchy)(t, "third");
    expect(await rows(t, "switchy_inbox")).toBe(2);
  });

  it("tells a page whether to show the form, from the plugin's settings", () => {
    createPluginRegistry([switchPlugin("always")]);
    const switched = stores.get("switchy");
    expect(switched?.isOpen({ formOn: true, label: "" })).toBe(true);
    expect(switched?.isOpen({ formOn: false, label: "" })).toBe(false);
    expect(stores.get("always")?.isOpen({ formOn: false, label: "" })).toBe(true);
  });

  it("refuses at start a switch that is not a boolean setting, or a plugin without settings", () => {
    expect(() => createPluginRegistry([switchPlugin("typo", { enabledBy: "formOff" })])).toThrow(/enabledBy/);
    expect(() => createPluginRegistry([switchPlugin("text", { enabledBy: "label" })])).toThrow(/enabledBy/);
    const { settings: _, ...bare } = switchPlugin("bare", { enabledBy: "formOn" });
    expect(() => createPluginRegistry([bare])).toThrow(/enabledBy/);
  });
});

describe("a form field switched by a plugin setting", () => {
  type Note = { title: string; email?: string };
  /** Drops what it does not know, so only core can refuse a switched-off field. */
  const note: Parser<Note> = {
    safeParse(v) {
      const { title, email } = v as Note;
      return { success: true, data: { title, ...(email !== undefined && { email }) } };
    },
  };
  const asks = (id: string, email: string): PluginDefinition => ({
    ...withSetup(id, (ctx) => {
      stores.set(
        id,
        ctx.forms.public({ name: "note", fields: note, table: `${id}_inbox`, fieldsEnabledBy: { email } }),
      );
    }),
    migrations: [{ id: "0001_inbox", sql: TABLE(id) }],
    settings: switches,
  });
  const asking = createPluginRegistry([asks("asky", "formOn")]);
  const setAsk = (t: TestDeps, formOn: boolean) =>
    updateSettings(t.deps, owner, { plugins: { asky: "on" }, pluginSettings: { asky: { formOn } } });
  const send = (t: TestDeps, fields: Note) =>
    asking[0]?.publicForms[0]?.submit({
      readBody: async () => ({ json: { fields, captchaToken: "x" }, files: [] }),
      deps: t.deps,
      storage: t.storage,
      human: async () => ({ ip: "198.51.100.7" }),
    });
  const withEmail = { title: "Hi", email: "reader@example.com" };

  async function askSite(formOn: boolean) {
    const t = await createTestDeps();
    await migratePlugins(t.deps.db, asking);
    await setAsk(t, formOn);
    return t;
  }

  it("refuses an entry with the field while the setting is off, names it and stores nothing", async () => {
    const t = await askSite(false);
    await expect(send(t, withEmail)).rejects.toMatchObject({
      code: "validation",
      fields: { email: [expect.any(String)] },
    });
    expect(await rows(t, "asky_inbox")).toBe(0);
  });

  it("takes an entry without the field while the setting is off", async () => {
    const t = await askSite(false);
    await send(t, { title: "Hi" });
    expect(await rows(t, "asky_inbox")).toBe(1);
  });

  it("follows a change of the setting, and keeps earlier entries readable", async () => {
    const t = await askSite(true);
    await send(t, withEmail);
    await setAsk(t, false);
    await expect(send(t, withEmail)).rejects.toMatchObject({ code: "validation" });
    const entries = await listFormEntries(t.deps, stores.get("asky") as FormStore);
    expect(entries.map((e) => e.data)).toEqual([withEmail]);
  });

  it("refuses at start a switch that is not a boolean setting", () => {
    for (const key of ["typo", "label"]) {
      expect(() => createPluginRegistry([asks("bad", key)])).toThrow(/fieldsEnabledBy\.email/);
    }
  });
});

describe("a form's own hourly limit", () => {
  it("blocks the fourth entry within an hour from one sender at perHour 3", async () => {
    const t = await site(true);
    for (let i = 0; i < 3; i++) await sendTo(slowy)(t, `n${i}`);
    await expect(sendTo(slowy)(t, "fourth")).rejects.toMatchObject({ code: "rate_limited" });
    expect(await rows(t, "slowy_inbox")).toBe(3);
  });

  it("still takes entries from another sender", async () => {
    const t = await site(true);
    for (let i = 0; i < 3; i++) await sendTo(slowy)(t, `n${i}`);
    await sendTo(slowy)(t, "other", "203.0.113.9");
    expect(await rows(t, "slowy_inbox")).toBe(4);
  });

  it("opens again an hour later", async () => {
    const t = await site(true);
    for (let i = 0; i < 3; i++) await sendTo(slowy)(t, `n${i}`);
    t.clock.advance(3_600_001);
    await sendTo(slowy)(t, "later");
    expect(await rows(t, "slowy_inbox")).toBe(4);
  });

  it("refuses at start a limit below 1, above the core limit or not whole", () => {
    for (const perHour of [0, 6, 2.5]) {
      expect(() => createPluginRegistry([switchPlugin("bad", { perHour })])).toThrow(/perHour/);
    }
  });
});
