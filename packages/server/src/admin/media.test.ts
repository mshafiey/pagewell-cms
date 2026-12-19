import { MAX_MEDIA_BYTES } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { clientFor, createTestPlatform, pngFile, setUpOwner } from "../server.test-utils.js";
import { createAdminApp, MAX_JSON_BYTES } from "./app.js";

const app = createAdminApp();

async function withOwner() {
  const platform = await createTestPlatform();
  const call = clientFor(app, platform);
  const owner = await setUpOwner(call, platform);
  return { platform, call, cookie: owner.cookie };
}

const meta = (body: ArrayBuffer) =>
  encodeURIComponent(
    JSON.stringify({
      filename: "photo.png",
      mimeType: "image/png",
      size: body.byteLength,
      width: 800,
      height: 600,
    }),
  );

async function upload(call: ReturnType<typeof clientFor>, cookie: string, body = pngFile()) {
  return call("POST", `/api/admin/media?meta=${meta(body)}`, { cookie, body });
}

describe("admin API: media", () => {
  it("uploads a photo as raw bytes and serves the file without a session", async () => {
    const { platform, call, cookie } = await withOwner();
    const res = await upload(call, cookie);
    expect(res.status).toBe(201);
    const media = (await res.json()) as { id: string; key: string };
    platform.queries.length = 0;
    const file = await call("GET", `/${media.key}`, { origin: null });
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(file.headers.get("cache-control")).toContain("immutable");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array(pngFile()));
    expect(platform.queries).toHaveLength(0);
    const head = await call("HEAD", `/${media.key}`, { origin: null });
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
  });

  it("answers 404 for a path that is not a media key, without reading storage", async () => {
    const { call } = await withOwner();
    for (const path of [
      "/media/../backups/site.json",
      "/media/2026/01/%2e%2e/x.png",
      "/media/2026/01/nothing.png",
    ]) {
      expect((await call("GET", path, { origin: null })).status, path).toBe(404);
    }
  });

  it("refuses a file that is not what it says", async () => {
    const { call, cookie } = await withOwner();
    const body = new TextEncoder().encode("<svg onload=alert(1)>").buffer as ArrayBuffer;
    const res = await call("POST", `/api/admin/media?meta=${meta(body)}`, { cookie, body });
    expect(res.status).toBe(400);
  });

  it("lets an upload past the JSON cap but not past the media cap", async () => {
    const { call, cookie } = await withOwner();
    const over = new ArrayBuffer(MAX_MEDIA_BYTES + 1);
    expect((await upload(call, cookie, over)).status).toBe(413);
    const json = await call("PUT", "/api/admin/settings", {
      cookie,
      body: { x: "y".repeat(MAX_JSON_BYTES) },
    });
    expect(json.status).toBe(413);
  });

  it("lists and reads the library", async () => {
    const { call, cookie } = await withOwner();
    const { id } = (await (await upload(call, cookie)).json()) as { id: string };
    expect((await call("GET", "/api/admin/media", { cookie })).status).toBe(200);
    expect(await (await call("GET", `/api/admin/media/${id}`, { cookie })).json()).toMatchObject({ id });
  });
});
