import { createPost } from "@pagewell/core";
import type { OutgoingFetch } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { doc, testSite } from "../public/public.test-utils.js";
import { createServer } from "../server.js";

// The signed webhook's admin routes and its delivery by the jobs runner (ADR 0063).

const HOOK = "https://receiver.example.com/hooks/pagewell";

describe("admin: webhook", () => {
  it("shows the secret only in the answer of a set or a rotation", async () => {
    const { call, cookie } = await testSite(["en"]);
    const set = await call("PUT", "/api/admin/webhook", { cookie, body: { url: HOOK } });
    expect(set.status).toBe(200);
    const { secret } = (await set.json()) as { secret: string };
    const read = await (await call("GET", "/api/admin/webhook", { cookie })).text();
    expect(JSON.parse(read)).toEqual({
      webhook: { url: HOOK, host: "receiver.example.com", updatedAt: expect.any(String) },
    });
    expect(read).not.toContain(secret);
    const rotated = (await (await call("POST", "/api/admin/webhook/rotate", { cookie })).json()) as {
      secret: string;
    };
    expect(rotated.secret).not.toBe(secret);
    const audit = await (await call("GET", "/api/admin/audit", { cookie })).text();
    expect(audit).toContain("webhook.rotate");
    expect(audit).not.toContain(secret);
    expect(audit).not.toContain(rotated.secret);
    expect((await call("DELETE", "/api/admin/webhook", { cookie })).status).toBe(204);
    expect(await (await call("GET", "/api/admin/webhook", { cookie })).json()).toEqual({ webhook: null });
  });

  it("refuses a private address and a signed-out caller", async () => {
    const { call, cookie } = await testSite(["en"]);
    const local = await call("PUT", "/api/admin/webhook", { cookie, body: { url: "https://10.0.0.8/hook" } });
    expect(local.status).toBe(400);
    expect((await call("GET", "/api/admin/webhook")).status).toBe(401);
  });

  it("publishes without waiting for the receiver; the next jobs run sends the change with public links", async () => {
    const { call, cookie, platform, deps, owner } = await testSite(["en"]);
    const calls: string[] = [];
    const bodies: string[] = [];
    const fetch: OutgoingFetch = async (url, init) => {
      calls.push(url.href);
      bodies.push(init.body ?? "");
      return new Response(null, { status: 204 });
    };
    platform.fetch = fetch;
    await call("PUT", "/api/admin/webhook", { cookie, body: { url: HOOK } });
    const post = await createPost(deps, owner, {
      translations: [{ locale: "en", title: "Kettle", slug: "kettle", body: doc("x") }],
    });
    const published = await call("POST", `/api/admin/posts/${post.id}/transition`, {
      cookie,
      body: { to: "published" },
    });
    expect(published.status).toBe(200);
    expect(calls).toEqual([]);
    const site = "https://www.example.test";
    const report = await createServer({ public: { siteOrigin: site } }).runJobs(platform);
    expect(report.failed).toEqual([]);
    expect(calls).toEqual([HOOK]);
    expect(JSON.parse(bodies[0] ?? "").links).toEqual([{ locale: "en", url: `${site}/en/kettle/` }]);
  });
});
