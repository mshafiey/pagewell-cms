import { createPluginRegistry } from "@pagewell/core/plugins";
import { plainText } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  definePlugin,
  type FormStore,
  listFormEntries,
  type PluginFormPhotos,
  purgeFormEntries,
} from "./index.js";
import { type PluginTest, testPlugin } from "./testing.js";

// Photos with a visitor form (ADR 0051): one entry counts once for the hourly limit; a purge takes its photos.

const Tip = z.strictObject({ what: plainText(200) });
const TABLE = `CREATE TABLE cam_tips (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, photos TEXT);
--> statement-breakpoint
CREATE INDEX cam_tips_sender ON cam_tips (ip_hash, created_at);`;
const chunk = (type: string, data: number[]) => [
  0,
  0,
  0,
  data.length,
  ...[...type].map((c) => c.charCodeAt(0)),
  ...data,
  0,
  0,
  0,
  0,
];
/** A whole (tiny) PNG: signature, IHDR, IDAT and IEND, so the metadata check can read it to the end. */
const PNG = new Uint8Array([
  ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  ...chunk("IHDR", [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
  ...chunk("IDAT", [1, 2]),
  ...chunk("IEND", []),
]);
const photo = () => PNG.slice().buffer;

let store: FormStore<z.infer<typeof Tip>> | undefined;
const cam = (photos: Partial<PluginFormPhotos> = {}, sql = TABLE, id = "cam") =>
  definePlugin({
    id,
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Cam", what: "Tips with photos.", adds: "a tip form.", icon: "camera" },
    permissions: [],
    migrations: [{ id: "0001_tips", sql: sql.replaceAll("cam_", `${id}_`) }],
    setup(ctx) {
      const form = ctx.forms.public({
        name: "tip",
        fields: Tip,
        table: `${id}_tips`,
        perHour: 3,
        photos: { max: 1, permission: "posts:read", ...photos },
      });
      if (id === "cam") store = form;
    },
  });
const CAM = cam();
const send = (t: PluginTest, files: ArrayBuffer[] = [photo()]) =>
  t.send("tip", { fields: { what: "Smoke" }, captchaToken: "x" }, "198.51.100.9", files);

describe("photos with a visitor form", () => {
  let t: PluginTest;
  beforeEach(async () => {
    t = await testPlugin(CAM);
    await t.turnOn();
  });

  it("keep the names of an entry's photos with the entry", async () => {
    await send(t);
    const [entry] = await listFormEntries(t.deps, store as NonNullable<typeof store>);
    expect(entry?.photos).toEqual([expect.stringMatching(/-1\.png$/)]);
    expect([...t.storage.files.keys()]).toEqual([`plugins/cam/tip/${entry?.photos?.[0]}`]);
  });

  it("count one entry once for the hourly limit, photos or not", async () => {
    await send(t);
    await send(t, []);
    await send(t);
    await expect(send(t)).rejects.toMatchObject({ code: "rate_limited" });
    expect(t.storage.files.size).toBe(2);
  });

  it("go with their entry when a purge removes it", async () => {
    await send(t);
    t.clock.advance(31 * 86_400_000);
    expect(await purgeFormEntries(t.deps, store as NonNullable<typeof store>, 30)).toBe(1);
    expect(t.storage.files.size).toBe(0);
  });

  it("stay with their entry when storage fails during a purge, so the next purge tries again", async () => {
    await send(t);
    t.clock.advance(31 * 86_400_000);
    const form = store as NonNullable<typeof store>;
    const down = { ...t.storage, delete: () => Promise.reject(new Error("storage down")) };
    await expect(purgeFormEntries({ ...t.deps, storage: down }, form, 30)).rejects.toThrow(/storage down/);
    expect(await listFormEntries(t.deps, form)).toHaveLength(1);
    expect(await purgeFormEntries(t.deps, form, 30)).toBe(1);
    expect(t.storage.files.size).toBe(0);
  });

  it("fail the start without a photos column, or with too many or too large photos", () => {
    expect(() => createPluginRegistry([cam({}, TABLE.replace(", photos TEXT", ""), "cama")])).toThrow(
      /photos TEXT/,
    );
    expect(() => createPluginRegistry([cam({ max: 4 }, TABLE, "camb")])).toThrow(/photos.max/);
    expect(() => createPluginRegistry([cam({ maxBytes: 6 * 1024 * 1024 }, TABLE, "camc")])).toThrow(
      /maxBytes/,
    );
  });
});
