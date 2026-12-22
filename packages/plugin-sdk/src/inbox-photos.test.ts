import { plainText } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { definePlugin, type FormStore, listInboxEntries, purgeFormEntries, setInboxStatus } from "./index.js";
import { screenFields } from "./screen-fields.js";
import { type PluginTest, personAs, testPlugin } from "./testing.js";

// An inbox entry's private photos (ADR 0051) in the admin inbox: names only, and only for people with
// the form's photo permission; the files come from the form's own photo route.

const Tip = z.strictObject({ what: plainText(200) });
const TABLE = `CREATE TABLE snap_tips (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', photos TEXT, status_at TEXT);`;
const PNG = new Uint8Array([
  ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  ...[0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0, 0, 0, 0],
  ...[0, 0, 0, 2, 73, 68, 65, 84, 1, 2, 0, 0, 0, 0],
  ...[0, 0, 0, 0, 73, 69, 78, 68, 0, 0, 0, 0],
]);

let store: FormStore<z.infer<typeof Tip>>;
const SNAP = definePlugin({
  id: "snap",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Snap", what: "Tips with photos.", adds: "a tips inbox.", icon: "camera" },
  permissions: [
    { permission: "snap:inbox", roles: ["owner", "admin", "editor"] },
    { permission: "snap:photos", roles: ["owner", "admin"] },
  ],
  migrations: [{ id: "0001_tips", sql: TABLE }],
  setup(ctx) {
    store = ctx.forms.public({
      name: "tip",
      fields: Tip,
      table: "snap_tips",
      photos: { max: 1, permission: "snap:photos" },
      inbox: {
        label: "Tips",
        permission: "snap:inbox",
        statuses: ["new", "done"],
        fields: screenFields(Tip),
      },
    });
  },
});

type Entry = { id: string; photos?: string[] };
const list = async (t: PluginTest, role: "owner" | "editor") =>
  ((await t.admin("GET", "/inbox/tip/entries", { actor: personAs(role) })) as { items: Entry[] }).items;

describe("an inbox entry's photos", () => {
  let t: PluginTest;
  beforeEach(async () => {
    t = await testPlugin(SNAP);
    await t.turnOn();
    await t.send("tip", { fields: { what: "Smoke" }, captchaToken: "x" }, "198.51.100.9", [
      PNG.slice().buffer,
    ]);
  });

  it("names them for a person with the photo permission, in the list, one entry and after a change", async () => {
    const [entry] = await list(t, "owner");
    expect(entry?.photos).toEqual([expect.stringMatching(/-1\.png$/)]);
    const path = `/inbox/tip/entries/${entry?.id}`;
    expect(await t.admin("GET", path, { actor: personAs("owner") })).toMatchObject({ photos: entry?.photos });
    const changed = await t.admin("PUT", path, { actor: personAs("owner"), body: { status: "done" } });
    expect(changed).toMatchObject({ status: "done", photos: entry?.photos });
  });

  it("leaves them out for a person who may read the inbox but not see its photos", async () => {
    const [entry] = await list(t, "editor");
    expect(entry).toBeDefined();
    expect(entry).not.toHaveProperty("photos");
  });

  it("go together with the entry in a purge by status, also when a person opens it again meanwhile", async () => {
    const id = (await list(t, "owner"))[0]?.id ?? "";
    await setInboxStatus(t.deps, null, store, id, "done");
    t.clock.advance(31 * 86_400_000);
    const storage = {
      ...t.storage,
      delete: async (...args: Parameters<typeof t.storage.delete>) => {
        await setInboxStatus(t.deps, null, store, id, "new");
        return t.storage.delete(...args);
      },
    };
    expect(await purgeFormEntries({ ...t.deps, storage }, store, 30, { status: "done" })).toBe(1);
    expect(await listInboxEntries(t.deps, store)).toEqual([]);
    expect(t.storage.files.size).toBe(0);
  });
});
