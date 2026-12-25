import { describe, expect, it } from "vitest";
import { clientFor, createTestPlatform, setUpOwner } from "../server.test-utils.js";
import { createAdminApp } from "./app.js";

const app = createAdminApp();

async function withOwner() {
  const platform = await createTestPlatform();
  const call = clientFor(app, platform);
  const owner = await setUpOwner(call, platform);
  return { platform, call, cookie: owner.cookie };
}

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const translation = { locale: "en", title: "First post", slug: "first-post", body: doc("Hello") };
const newPost = { translations: [translation] };

describe("admin API: posts and pages", () => {
  it("makes, reads, changes and publishes a post", async () => {
    const { call, cookie } = await withOwner();
    const made = await call("POST", "/api/admin/posts", { cookie, body: newPost });
    expect(made.status).toBe(201);
    const post = (await made.json()) as { id: string; status: string };
    expect(post.status).toBe("draft");

    const changed = await call("PUT", `/api/admin/posts/${post.id}`, {
      cookie,
      body: { translations: [{ ...translation, title: "Better title" }] },
    });
    expect(JSON.stringify(await changed.json())).toContain("Better title");
    const published = await call("POST", `/api/admin/posts/${post.id}/transition`, {
      cookie,
      body: { to: "published" },
    });
    expect(await published.json()).toMatchObject({ status: "published" });
    const list = await call("GET", "/api/admin/posts", { cookie });
    expect(((await list.json()) as { items: unknown[] }).items).toHaveLength(1);
  });

  it("refuses a save over a version the person did not open", async () => {
    const { call, cookie } = await withOwner();
    const made = await call("POST", "/api/admin/posts", { cookie, body: newPost });
    const { id, updatedAt } = (await made.json()) as { id: string; updatedAt: string };
    const save = (title: string, baseRevision: string) =>
      call("PUT", `/api/admin/posts/${id}`, {
        cookie,
        body: { translations: [{ ...translation, title }], baseRevision },
      });
    expect((await save("Too late", "2020-01-01T00:00:00.000Z")).status).toBe(409);
    expect((await save("In time", updatedAt)).status).toBe(200);
    const now = await call("GET", `/api/admin/posts/${id}`, { cookie });
    expect(await now.json()).toMatchObject({ translations: [{ title: "In time" }] });
  });

  it("brings an older version back only over the version the person opened", async () => {
    const { call, cookie } = await withOwner();
    const made = await call("POST", "/api/admin/posts", { cookie, body: newPost });
    const { id } = (await made.json()) as { id: string };
    const body = { translations: [{ ...translation, title: "Newer" }] };
    await call("PUT", `/api/admin/posts/${id}`, { cookie, body });
    const list = await call("GET", `/api/admin/posts/${id}/revisions`, { cookie });
    const [version] = (await list.json()) as { id: string }[];
    const path = `/api/admin/posts/${id}/revisions/${version?.id}/restore`;
    const stale = await call("POST", `${path}?baseRevision=2020-01-01T00:00:00.000Z`, { cookie });
    expect(stale.status).toBe(409);
    expect((await call("POST", `${path}?baseRevision=yesterday`, { cookie })).status).toBe(400);
    // Without a version, and with the JSON type but no body, it restores as it always did.
    const back = await call("POST", path, { cookie, headers: { "content-type": "application/json" } });
    expect(await back.json()).toMatchObject({ translations: [{ title: "First post" }] });
  });

  it("moves a post to the trash, brings it back and deletes it for good", async () => {
    const { call, cookie } = await withOwner();
    const { id } = (await (await call("POST", "/api/admin/posts", { cookie, body: newPost })).json()) as {
      id: string;
    };
    expect((await call("POST", `/api/admin/posts/${id}/trash`, { cookie })).status).toBe(204);
    expect((await call("POST", `/api/admin/posts/${id}/restore`, { cookie })).status).toBe(204);
    await call("POST", `/api/admin/posts/${id}/trash`, { cookie });
    expect((await call("DELETE", `/api/admin/posts/${id}`, { cookie })).status).toBe(204);
    expect((await call("GET", `/api/admin/posts/${id}`, { cookie })).status).toBe(404);
  });

  it("refuses a post with a bad body and names the field", async () => {
    const { call, cookie } = await withOwner();
    const res = await call("POST", "/api/admin/posts", {
      cookie,
      body: { translations: [{ ...translation, slug: "Not A Slug" }] },
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { fields: object } }).error.fields).toHaveProperty([
      "translations.0.slug",
    ]);
  });

  it("refuses an id that is not an id before any service runs", async () => {
    const { call, cookie } = await withOwner();
    expect((await call("GET", "/api/admin/posts/..%2Fsecrets", { cookie })).status).toBe(400);
  });

  it("lists pages and counts them", async () => {
    const { call, cookie } = await withOwner();
    expect((await call("GET", "/api/admin/pages", { cookie })).status).toBe(200);
    expect((await call("GET", "/api/admin/pages/counts", { cookie })).status).toBe(200);
  });
});

describe("admin API: structure, review and site", () => {
  it("lists categories, tags, menus and redirects", async () => {
    const { call, cookie } = await withOwner();
    expect((await call("GET", "/api/admin/categories", { cookie })).status).toBe(200);
    expect((await call("GET", "/api/admin/tags", { cookie })).status).toBe(200);
    expect((await call("GET", "/api/admin/menus", { cookie })).status).toBe(200);
    expect((await call("GET", "/api/admin/redirects", { cookie })).status).toBe(200);
  });

  it("answers the review screens, the site preview and the read-only views", async () => {
    const { call, cookie } = await withOwner();
    for (const path of [
      "/api/admin/approvals",
      "/api/admin/business",
      "/api/admin/ai-notes",
      "/api/admin/messages",
      "/api/admin/site-draft",
      "/api/admin/site-draft/lists",
      "/api/admin/site-draft/check",
      "/api/admin/sandbox",
      "/api/admin/seo/health",
      "/api/admin/export?part=site",
    ]) {
      expect((await call("GET", path, { cookie })).status, path).toBe(200);
    }
  });

  it("reads and refuses the AI note of a plugin item by its id", async () => {
    const { call, cookie } = await withOwner();
    const path = "/api/admin/ai-notes/items/01J00000000000000000000009";
    const empty = await call("GET", path, { cookie });
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual({ note: null });
    expect((await call("PUT", path, { cookie, body: { text: "Longer" } })).status).toBe(404);
    expect((await call("GET", path)).status).toBe(401);
    expect((await call("GET", "/api/admin/ai-notes/items/x%20y", { cookie })).status).toBe(400);
  });

  it("refuses every content route without a session", async () => {
    const { call } = await withOwner();
    for (const path of [
      "/api/admin/posts",
      "/api/admin/pages",
      "/api/admin/media",
      "/api/admin/site-draft",
      "/api/admin/site-draft/check",
    ]) {
      expect((await call("GET", path)).status, path).toBe(401);
    }
  });
});
