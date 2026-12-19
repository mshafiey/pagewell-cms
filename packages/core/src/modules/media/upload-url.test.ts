import { afterEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "../../actor.js";
import { mediaTestDeps, USER, wholePng } from "./media.test-utils.js";
import { safePhotoUrl, uploadMediaFromUrl } from "./upload-url.js";

// The server fetches only an https photo on a named host (no machine's address).
describe("safePhotoUrl", () => {
  it("takes an https address of a named host", () => {
    expect(safePhotoUrl("https://photos.example.com/me.jpg?x=1")?.hostname).toBe("photos.example.com");
  });

  it("refuses http, IP numbers, local names, ports, user info and junk", () => {
    for (const bad of [
      "http://example.com/a.jpg",
      "https://127.0.0.1/a.jpg",
      "https://[::1]/a.jpg",
      "https://169.254.169.254/latest",
      "https://localhost/a.jpg",
      "https://localhost./a.jpg",
      "https://printer.local/a.jpg",
      "https://intranet/a.jpg",
      "https://example.com:8443/a.jpg",
      "https://me:pw@example.com/a.jpg",
      "file:///etc/passwd",
      "not a url",
    ])
      expect(safePhotoUrl(bad), bad).toBeNull();
  });
});

describe("uploadMediaFromUrl", () => {
  const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };
  afterEach(() => vi.unstubAllGlobals());

  it("stores the photo at the address as the actor's upload", async () => {
    const t = await mediaTestDeps();
    const photo = () => new Response(wholePng(1), { headers: { "content-type": "image/png" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => photo()),
    );
    const media = await uploadMediaFromUrl(t.deps, ai, "https://photos.example.com/a.png");
    expect(media).toMatchObject({ uploadedBy: USER, width: 800, height: 600, filename: "photo.png" });
  });

  it("asks the platform's outgoing fetch for every redirect hop", async () => {
    const t = await mediaTestDeps();
    const asked: string[] = [];
    const deps = {
      ...t.deps,
      fetch: async (url: URL) => {
        asked.push(url.href);
        return url.pathname === "/a"
          ? new Response(null, { status: 302, headers: { location: "https://cdn.example.com/b.png" } })
          : new Response(wholePng(1), { headers: { "content-type": "image/png" } });
      },
    };
    await uploadMediaFromUrl(deps, ai, "https://photos.example.com/a");
    expect(asked).toEqual(["https://photos.example.com/a", "https://cdn.example.com/b.png"]);
  });

  it("refuses a redirect to a local address and a page that is not a photo", async () => {
    const t = await mediaTestDeps();
    const toLocal = new Response(null, { status: 302, headers: { location: "https://localhost/a.png" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => toLocal),
    );
    await expect(uploadMediaFromUrl(t.deps, ai, "https://photos.example.com/a")).rejects.toMatchObject({
      code: "validation",
    });
    const page = new Response("<html>", { headers: { "content-type": "text/html" } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => page),
    );
    await expect(uploadMediaFromUrl(t.deps, ai, "https://photos.example.com/a")).rejects.toMatchObject({
      code: "validation",
    });
    expect(t.storage.files.size).toBe(0);
  });
});
