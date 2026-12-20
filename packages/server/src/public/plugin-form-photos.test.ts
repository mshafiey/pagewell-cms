import { createPluginRegistry, definePlugin, listFormEntries, migratePlugins } from "@pagewell/core/plugins";
import type { MemoryStorage } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { type TestSite, testSite } from "./public.test-utils.js";

const files = (s: TestSite) => (s.platform.storage as MemoryStorage).files;

// Visitor photos with a plugin form (ADR 0051): multipart in, checked, stripped, stored privately.

type Tip = { text: string };
const fields = {
  safeParse: (v: unknown) => {
    const text = (v as Partial<Tip> | null)?.text;
    return typeof text === "string" && text !== ""
      ? { success: true as const, data: { text } }
      : { success: false as const, error: { issues: [{ path: ["text"], message: "Required" }] } };
  },
};

const snaps = definePlugin({
  id: "snaps",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Snaps", what: "Tips with photos.", adds: "a tip form.", icon: "grid" },
  permissions: [{ permission: "snaps:read", roles: ["owner", "editor"] }],
  migrations: [
    {
      id: "0001_tips",
      sql: `CREATE TABLE snaps_tips (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
        created_at TEXT NOT NULL, photos TEXT);`,
    },
  ],
  setup(ctx) {
    const tip = ctx.forms.public({
      name: "tip",
      fields,
      table: "snaps_tips",
      photos: { max: 2, maxBytes: 64 * 1024, permission: "snaps:read" },
    });
    ctx.routes.admin({
      method: "GET",
      path: "/tips",
      permission: "snaps:read",
      handler: async ({ deps }) => ({ items: await listFormEntries(deps, tip) }),
    });
  },
});
const plugins = createPluginRegistry([snaps]);
const PATH = "/api/public/plugins/snaps/forms/tip";

const text = (t: string) => [...t].map((c) => c.charCodeAt(0));
/** A JPEG segment: marker, length, data. */
const seg = (marker: number, data: number[]) => [
  0xff,
  marker,
  (data.length + 2) >> 8,
  (data.length + 2) & 0xff,
  ...data,
];
/** A tiny JPEG with a comment that names a place, as a camera writes one. */
const jpeg = () =>
  new Uint8Array([
    0xff,
    0xd8,
    ...seg(0xfe, text("GPS 52N 13E")),
    ...seg(0xc0, [8, 0, 1, 0, 1, 3]),
    ...[0xff, 0xda, 0, 4, 1, 2, 0xaa, 0xbb, 0xff, 0xd9],
  ]);

function body(files: Uint8Array[], text = "Bridge closed") {
  const data = new FormData();
  data.set("payload", JSON.stringify({ fields: { text }, captchaToken: "pass" }));
  for (const f of files) data.append("photo", new Blob([f.slice().buffer]), "x.jpg");
  return data;
}

async function site() {
  const s = await testSite(["en"], { plugins });
  await migratePlugins(s.platform.db, plugins);
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { snaps: "on" } } });
  const entries = async () =>
    (
      (await (await s.call("GET", "/api/admin/plugins/snaps/tips", { cookie: s.cookie })).json()) as {
        items: { photos: string[] }[];
      }
    ).items;
  return { ...s, entries };
}

describe("public site: photos with a plugin form", () => {
  it("stores a photo without its hidden data under the plugin's own prefix, never in media", async () => {
    const s = await site();
    const res = await s.call("POST", PATH, { body: body([jpeg()]) });
    expect(res.status).toBe(201);
    const [entry] = await s.entries();
    const [name] = entry?.photos ?? [];
    expect(name).toMatch(/^[0-9a-z]{26}-1\.jpg$/);
    const keys = [...files(s).keys()];
    expect(keys).toEqual([`plugins/snaps/tip/${name}`]);
    const stored = new Uint8Array(files(s).get(keys[0] ?? "")?.body ?? new ArrayBuffer(0));
    expect(String.fromCharCode(...stored)).not.toContain("GPS");
    expect(stored.slice(-4)).toEqual(new Uint8Array([0xaa, 0xbb, 0xff, 0xd9]));
    expect((await s.call("GET", `/${keys[0]}`)).status).toBe(404);
  });

  it("refuses a file that is not a photo, too many photos and a too large one, storing nothing", async () => {
    const s = await site();
    const svg = new TextEncoder().encode("<svg onload=alert(1)>");
    for (const files of [[svg], [jpeg(), jpeg(), jpeg()], [new Uint8Array(70 * 1024).fill(0xff)]]) {
      expect((await s.call("POST", PATH, { body: body(files) })).status).toBe(400);
    }
    expect(await s.entries()).toEqual([]);
    expect(files(s).size).toBe(0);
  });

  it("shows a photo to a person with the form's permission only, as a private file", async () => {
    const s = await site();
    await s.call("POST", PATH, { body: body([jpeg()]) });
    const name = (await s.entries())[0]?.photos[0];
    const url = `/api/admin/plugins/snaps/forms/tip/photos/${name}`;
    const res = await s.call("GET", url, { cookie: s.cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect((await s.call("GET", url)).status).toBe(401);
    const odd = await s.call("GET", "/api/admin/plugins/snaps/forms/tip/photos/..%2F..%2Fmedia", {
      cookie: s.cookie,
    });
    expect(odd.status).toBe(404);
  });
});
