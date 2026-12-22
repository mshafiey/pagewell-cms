import { createPost } from "@pagewell/core";
import type { OutgoingFetch } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { doc, type TestSite, testSite } from "../public/public.test-utils.js";
import { createServer } from "../server.js";

// The signed webhook's admin routes and its delivery by the jobs runner (ADR 0063).

const HOOK = "https://receiver.example.com/hooks/pagewell";

/** A post published through the admin API, so the change is queued as in a real site. */
async function publishKettle({ call, cookie, deps, owner }: TestSite) {
  const { id } = await createPost(deps, owner, {
    translations: [{ locale: "en", title: "Kettle", slug: "kettle", body: doc("x") }],
  });
  return call("POST", `/api/admin/posts/${id}/transition`, { cookie, body: { to: "published" } });
}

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
    const site = await testSite(["en"]);
    const { call, cookie, platform } = site;
    const calls: string[] = [];
    const bodies: string[] = [];
    const fetch: OutgoingFetch = async (url, init) => {
      calls.push(url.href);
      bodies.push(init.body ?? "");
      return new Response(null, { status: 204 });
    };
    platform.fetch = fetch;
    await call("PUT", "/api/admin/webhook", { cookie, body: { url: HOOK } });
    const published = await publishKettle(site);
    expect(published.status).toBe(200);
    expect(calls).toEqual([]);
    const siteOrigin = "https://www.example.test";
    const report = await createServer({ public: { siteOrigin } }).runJobs(platform);
    expect(report.failed).toEqual([]);
    expect(calls).toEqual([HOOK]);
    expect(JSON.parse(bodies[0] ?? "").links).toEqual([{ locale: "en", url: `${siteOrigin}/en/kettle/` }]);
  });

  it("uses the admin's host in the links when the site has no address of its own", async () => {
    const site = await testSite(["en"]);
    const { call, cookie, platform } = site;
    const bodies: string[] = [];
    platform.fetch = async (_url, init) => {
      bodies.push(init.body ?? "");
      return new Response(null, { status: 204 });
    };
    await call("PUT", "/api/admin/webhook", { cookie, body: { url: HOOK } });
    await publishKettle(site);
    await createServer().runJobs(platform);
    const url = `${platform.config.adminOrigin}/en/kettle/`;
    expect(JSON.parse(bodies[0] ?? "").links).toEqual([{ locale: "en", url }]);
  });
});
