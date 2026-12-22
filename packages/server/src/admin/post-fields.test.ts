import { createPluginRegistry, definePlugin, type Parser } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import { clientFor, createTestPlatform, setUpOwner } from "../server.test-utils.js";

// Plugin fields on posts through the admin API.

const noted: Parser<{ note: string }> = {
  safeParse(v) {
    const note = (v as { note?: unknown } | null)?.note;
    return typeof note === "string" && note.length <= 100
      ? { success: true, data: { note } }
      : { success: false, error: { issues: [{ path: ["note"], message: "Up to 100 letters" }] } };
  },
};
const fixes = definePlugin({
  id: "fixesapi",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Fixes", what: "Corrections.", adds: "a note on posts.", icon: "grid" },
  permissions: [],
  setup(ctx) {
    ctx.postFields.add({
      label: "Corrections",
      description: "What was corrected.",
      schema: noted,
      fields: [{ key: "note", label: "Note", kind: "textarea" }],
    });
  },
});
const server = createServer({ plugins: createPluginRegistry([fixes]) });
const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };

async function site() {
  const platform = await createTestPlatform();
  const call = clientFor(server, platform);
  const { cookie } = await setUpOwner(call, platform);
  await call("PUT", "/api/admin/settings", { cookie, body: { plugins: { fixesapi: "on" } } });
  const body = { translations: [{ locale: "en", title: "Storm", slug: "storm", body: doc }] };
  const post = (await (await call("POST", "/api/admin/posts", { cookie, body })).json()) as {
    id: string;
    updatedAt: string;
  };
  return { call, cookie, post, path: `/api/admin/posts/${post.id}/plugin-fields` };
}

describe("admin API: plugin fields on posts", () => {
  it("lists the form on the Apps list, saves a checked body and reads it back", async () => {
    const { call, cookie, path } = await site();
    const apps = (await (await call("GET", "/api/admin/plugins", { cookie })).json()) as {
      items: { id: string; postFields: unknown }[];
    };
    expect(apps.items.find((p) => p.id === "fixesapi")?.postFields).toMatchObject({ label: "Corrections" });
    const saved = await call("PUT", `${path}/fixesapi`, { cookie, body: { note: "Date fixed." } });
    expect(saved.status).toBe(200);
    expect(await (await call("GET", path, { cookie })).json()).toEqual({ fixesapi: { note: "Date fixed." } });
  });

  it("refuses a save over another version than the one named in the address", async () => {
    const { call, cookie, path, post } = await site();
    const save = (note: string, version: string) =>
      call("PUT", `${path}/fixesapi?baseRevision=${encodeURIComponent(version)}`, { cookie, body: { note } });
    expect((await save("Old.", "2020-01-01T00:00:00.000Z")).status).toBe(409);
    expect((await save("Bad.", "yesterday")).status).toBe(400);
    const saved = await save("Mine.", post.updatedAt);
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({ data: { note: "Mine." }, updatedAt: expect.any(String) });
    expect(await (await call("GET", path, { cookie })).json()).toEqual({ fixesapi: { note: "Mine." } });
  });

  it("refuses a body the plugin's schema refuses, an unknown plugin and a visitor without a session", async () => {
    const { call, cookie, path } = await site();
    expect((await call("PUT", `${path}/fixesapi`, { cookie, body: { note: 7 } })).status).toBe(400);
    expect((await call("PUT", `${path}/nothing`, { cookie, body: { note: "x" } })).status).toBe(404);
    expect((await call("PUT", `${path}/fixesapi`, { body: { note: "x" } })).status).toBe(401);
  });
});
