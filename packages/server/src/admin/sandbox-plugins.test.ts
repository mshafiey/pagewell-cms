import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { memoryAssets } from "@pagewell/core/ports";
import { SAMPLES } from "@pagewell/samples";
import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import { clientFor, createTestPlatform, setUpOwner } from "../server.test-utils.js";

const fields = {
  safeParse: (v: unknown) =>
    typeof (v as { title?: unknown } | null)?.title === "string"
      ? { success: true as const, data: v as { title: string } }
      : { success: false as const },
};
const note = (slug: string, title: string) => ({
  en: { slug, data: { title } },
  fa: { slug, data: { title } },
  de: { slug, data: { title } },
});

const notes = definePlugin({
  id: "notes",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Notes", what: "Short notes.", adds: "notes.", icon: "grid" },
  permissions: [
    { permission: "notes:edit_draft", roles: ["owner", "editor"] },
    { permission: "notes:publish", roles: ["owner", "editor"] },
  ],
  setup(ctx) {
    const type = ctx.contentTypes.register({
      ...{ name: "note", label: "Notes", fields, edit: "notes:edit_draft", publish: "notes:publish" },
    });
    ctx.samples.add(type, [note("welcome", "Welcome")]);
    ctx.routes.public({
      path: "/notes",
      handler: async ({ read }) => ({ items: await read.items(type, "en") }),
    });
  },
});
const server = createServer({ plugins: createPluginRegistry([notes]) });
const WEBP = new Uint8Array([82, 73, 70, 70, 8, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88]);
const photos = Object.values(SAMPLES).flatMap((s) =>
  s.photos.flatMap((p) => ["", "-480", "-960"].map((w) => [`samples/${p.file}${w}.webp`, WEBP] as const)),
);

describe("the sandbox with plugins", () => {
  it("loads the samples of the plugins that are on, and removes them on stop", async () => {
    const platform = await createTestPlatform();
    platform.assets = memoryAssets(Object.fromEntries(photos));
    const call = clientFor(server, platform);
    const { cookie } = await setUpOwner(call, platform);
    const titles = async () => {
      const res = await call("GET", "/api/public/plugins/notes/notes", { origin: null });
      return ((await res.json()) as { items: { data: { title: string } }[] }).items.map((i) => i.data.title);
    };
    await call("PUT", "/api/admin/settings", { cookie, body: { plugins: { notes: "on" } } });
    const start = await call("POST", "/api/admin/sandbox/start", { cookie, body: { preset: "personal" } });
    expect(start.status).toBe(200);
    expect(await titles()).toEqual(["Welcome"]);
    await call("POST", "/api/admin/sandbox/stop", { cookie });
    expect(await titles()).toEqual([]);
  });

  it("loads the same samples when the first setup starts with a sample", async () => {
    const platform = await createTestPlatform();
    platform.assets = memoryAssets(Object.fromEntries(photos));
    const call = clientFor(server, platform);
    const { cookie } = await setUpOwner(call, platform);
    await call("PUT", "/api/admin/settings", { cookie, body: { plugins: { notes: "on" } } });
    const body = { name: "Example", locales: ["en"], type: "blog", samples: true };
    expect((await call("POST", "/api/admin/site-setup", { cookie, body })).status).toBe(204);
    const notesOf = await call("GET", "/api/public/plugins/notes/notes", { origin: null });
    expect(await notesOf.json()).toMatchObject({ items: [{ data: { title: "Welcome" } }] });
  });

  it("does not start with a plugin whose sample post takes a slug of a sample site", () => {
    const slug = SAMPLES.company.posts[0]?.t.en.slug ?? "";
    const body = { type: "doc" as const, content: [{ type: "paragraph" as const }] };
    const text = { title: "Mine", slug, summary: "Mine", body };
    const clash = definePlugin({
      ...{ id: "clash", version: "1.0.0", requires: "^0.1.0", plan: "free", permissions: [] },
      about: { name: "Clash", what: "A clash.", adds: "a post.", icon: "grid" },
      setup: (ctx) => ctx.samples.posts([{ key: "mine", daysAgo: 1, t: { en: text, fa: text, de: text } }]),
    });
    const plugins = createPluginRegistry([clash]);
    expect(() => createServer({ plugins })).toThrow(`${slug} is used by another sample`);
  });
});
