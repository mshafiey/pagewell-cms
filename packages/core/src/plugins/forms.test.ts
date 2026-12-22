import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDeps, type TestDeps } from "../testing/index.js";
import type { PluginDefinition, PluginPublicForm } from "./contract.js";
import { migratePlugins } from "./migrations.js";
import { titled, turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const TABLE = `CREATE TABLE formy_inbox (id TEXT PRIMARY KEY, data TEXT NOT NULL,
  ip_hash TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX formy_inbox_sender ON formy_inbox (ip_hash, created_at);`;

function formPlugin(id: string, form: Partial<PluginPublicForm<unknown>> = {}): PluginDefinition {
  const migrations = [{ id: "0001_inbox", sql: TABLE.replaceAll("formy_", `${id}_`) }];
  return {
    ...withSetup(id, (ctx) =>
      ctx.forms.public({ name: "note", fields: titled, table: `${id}_inbox`, ...form }),
    ),
    migrations,
  };
}

const [formy] = createPluginRegistry([formPlugin("formy")]);
const send = (t: TestDeps, body: unknown, ip = "198.51.100.7") =>
  formy?.publicForms[0]?.submit({
    readBody: async () => ({ json: body, files: [] }),
    deps: t.deps,
    storage: t.storage,
    human: async () => ({ ip }),
  });
const rows = async (t: TestDeps) =>
  t.deps.db.all<{ data: string; ip_hash: string }>(sql`SELECT data, ip_hash FROM formy_inbox`);

async function ready() {
  const t = await createTestDeps();
  await migratePlugins(t.deps.db, [formy as NonNullable<typeof formy>]);
  await turnOn(t, "formy");
  return t;
}

describe("plugin visitor forms", () => {
  it("stores the parsed fields in the plugin's table with a hashed sender, never the IP", async () => {
    const t = await ready();
    await send(t, { fields: { title: "Hello" }, captchaToken: "x" });
    const [row] = await rows(t);
    expect(JSON.parse(row?.data ?? "")).toEqual({ title: "Hello" });
    expect(row?.ip_hash).not.toContain("198.51");
  });

  it("refuses fields that do not fit the schema before the captcha check", async () => {
    const t = await ready();
    let asked = false;
    const submit = formy?.publicForms[0]?.submit({
      readBody: async () => ({ json: { fields: {}, captchaToken: "x" }, files: [] }),
      deps: t.deps,
      storage: t.storage,
      human: async () => {
        asked = true;
        return { ip: undefined };
      },
    });
    await expect(submit).rejects.toMatchObject({ code: "validation" });
    expect(asked).toBe(false);
  });

  it("refuses markup in any field even when the plugin's schema allows it, and stores nothing", async () => {
    const t = await ready();
    const submit = send(t, { fields: { title: "<img src=x onerror=alert(1)>" }, captchaToken: "x" });
    await expect(submit).rejects.toMatchObject({
      code: "validation",
      fields: { title: [expect.any(String)] },
    });
    expect(await rows(t)).toHaveLength(0);
    await send(t, { fields: { title: "Is 2 < 3?" }, captchaToken: "x" });
    expect(await rows(t)).toHaveLength(1);
  });

  it("stores nothing for a filled trap field, but answers like success", async () => {
    const t = await ready();
    await send(t, { fields: { title: "Hi" }, captchaToken: "x", website: "spam" });
    expect(await rows(t)).toHaveLength(0);
  });

  it("limits one sender to five an hour", async () => {
    const t = await ready();
    for (let i = 0; i < 5; i++) await send(t, { fields: { title: `n${i}` }, captchaToken: "x" });
    await expect(send(t, { fields: { title: "six" }, captchaToken: "x" })).rejects.toMatchObject({
      code: "rate_limited",
    });
    await send(t, { fields: { title: "other" }, captchaToken: "x" }, "203.0.113.9");
    expect(await rows(t)).toHaveLength(6);
  });

  it("is a 404 while the plugin is off", async () => {
    const t = await createTestDeps();
    await migratePlugins(t.deps.db, [formy as NonNullable<typeof formy>]);
    await expect(send(t, { fields: { title: "Hi" }, captchaToken: "x" })).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("refuses at start a table that is not its own or not created, and a bad size cap", () => {
    expect(() => createPluginRegistry([formPlugin("forma", { table: "form_messages" })])).toThrow(/table/);
    expect(() => createPluginRegistry([formPlugin("formb", { table: "formb_other" })])).toThrow(/table/);
    expect(() => createPluginRegistry([formPlugin("formc", { maxBytes: 1_000_000 })])).toThrow(/maxBytes/);
    expect(() => createPluginRegistry([formPlugin("formd", { name: "Bad Name" })])).toThrow(/form name/);
  });
});
