import { createRedirect } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { addPost, testSite } from "./public.test-utils.js";

const EVIL = "https://evil.example";
const contact = {
  name: "A visitor",
  email: "visitor@example.test",
  message: "Hello",
  locale: "en",
  captchaToken: "pass",
};

describe("public site: security review fixes", () => {
  it("counts the public limit before a stored redirect is looked up", async () => {
    const site = await testSite(["en"], { limits: { public: { limit: 1, periodSeconds: 60 } } });
    await createRedirect(site.deps, site.owner, { from: "/old/", to: "/en/", status: 301 });
    expect((await site.call("GET", "/old/")).status).toBe(301);
    site.platform.queries.length = 0;
    const limited = await site.call("GET", "/old/");
    expect(limited.status).toBe(404);
    expect(site.platform.queries.some((sql) => sql.includes("redirect"))).toBe(false);
  });

  it("draws links with the site's origin whatever the Host header says", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello");
    const page = await (await site.call("GET", `${EVIL}/en/hello/`)).text();
    expect(page).toContain("https://admin.example.test/");
    expect(page).not.toContain("evil.example");
    const robots = await (await site.call("GET", `${EVIL}/robots.txt`)).text();
    expect(robots).toContain("Sitemap: https://admin.example.test/sitemap.xml");
  });

  it("keeps one cached page for every host name", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello");
    await site.call("GET", `${EVIL}/en/hello/`);
    await site.platform.background.settle();
    const res = await site.call("GET", "/en/hello/");
    expect(res.headers.get("x-cache")).toBe("hit");
    expect(await res.text()).not.toContain("evil.example");
  });

  it("refuses a form whose Origin matches a forged Host, and checks the captcha on the site", async () => {
    const site = await testSite(["en"]);
    const forged = await site.call("POST", `${EVIL}/api/public/contact`, { body: contact, origin: EVIL });
    expect(forged.status).toBe(403);
    const ok = await site.call("POST", `${EVIL}/api/public/contact`, { body: contact });
    expect(ok.status).toBe(201);
    expect(site.platform.captcha.calls.at(-1)).toMatchObject({ hostname: "admin.example.test" });
  });

  it("uses the admin's configured site origin for the public site", async () => {
    const site = await testSite(["en"], { admin: { siteOrigin: "https://site.example.test" } });
    const robots = await (await site.call("GET", "/robots.txt")).text();
    expect(robots).toContain("Sitemap: https://site.example.test/sitemap.xml");
  });
});
