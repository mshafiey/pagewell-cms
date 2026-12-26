import { describe, expect, it } from "vitest";
import { ADMIN_ORIGIN } from "../server.test-utils.js";
import { addCategory, addPage, addPost, testSite } from "./public.test-utils.js";

const html = (res: Response) => res.text();

describe("public site: live pages", () => {
  it("sends a visitor at / to their language, the cookie first", async () => {
    const site = await testSite();
    const asked = await site.call("GET", "/", { headers: { "accept-language": "fa-IR,fa;q=0.9" } });
    expect(asked.status).toBe(302);
    expect(asked.headers.get("location")).toBe("/fa/");
    expect(asked.headers.get("cache-control")).toBe("no-store");
    const picked = await site.call("GET", "/", {
      headers: { cookie: "pw_lang=en", "accept-language": "fa" },
    });
    expect(picked.headers.get("location")).toBe("/en/");
  });

  it("shows a published post and never a draft", async () => {
    const site = await testSite();
    await addPost(site, "en", "hello", { title: "Hello there" });
    await addPost(site, "en", "secret", { title: "Not yet", draft: true });
    const live = await site.call("GET", "/en/hello/");
    expect(live.status).toBe(200);
    expect(await html(live)).toContain("Hello there");
    expect(live.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const draft = await site.call("GET", "/en/secret/");
    expect(draft.status).toBe(404);
    expect(await html(draft)).not.toContain("Not yet");
    const home = await html(await site.call("GET", "/en/"));
    expect(home).toContain("Hello there");
    expect(home).not.toContain("Not yet");
  });

  it("draws a published page and its sections", async () => {
    const site = await testSite();
    await addPage(site, "en", "about", "We fix things");
    const res = await site.call("GET", "/en/about/");
    expect(res.status).toBe(200);
    expect(await html(res)).toContain("We fix things");
  });

  it("puts the page headers on every page: a strict CSP with no inline scripts", async () => {
    const site = await testSite();
    const res = await site.call("GET", "/en/");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("unsafe-inline' 'self'; script");
    expect(csp).toMatch(/frame-ancestors 'none'/);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000");
  });

  it("adds the captcha hosts the adapter names to scripts and frames", async () => {
    const site = await testSite(["en"], { public: { captchaHosts: ["https://captcha.example.test"] } });
    const csp = (await site.call("GET", "/en/")).headers.get("content-security-policy") ?? "";
    expect(csp).toContain("script-src 'self' https://captcha.example.test");
    expect(csp).toMatch(/frame-src [^;]*https:\/\/captcha\.example\.test/);
  });

  it("never serves the page of another site that shares the cache", async () => {
    const one = await testSite(["en"], { public: { siteOrigin: "https://one.example.test" } });
    const two = await testSite(["en"], { public: { siteOrigin: "https://two.example.test" } });
    two.platform.cache = one.platform.cache;
    await one.call("GET", "/en/");
    await one.platform.background.settle();
    const page = await two.call("GET", "/en/");
    expect(page.headers.get("x-cache")).toBeNull();
    expect(await page.text()).toContain('rel="canonical" href="https://two.example.test/en/"');
    expect((await one.call("GET", "/en/")).headers.get("x-cache")).toBe("hit");
  });

  it("keeps a drawn page until the site changes, then draws it again", async () => {
    const site = await testSite();
    await addPost(site, "en", "first", { title: "First one" });
    const miss = await site.call("GET", "/en/");
    expect(miss.headers.get("x-cache")).toBeNull();
    await site.platform.background.settle();
    const hit = await site.call("GET", "/en/");
    expect(hit.headers.get("x-cache")).toBe("hit");
    expect(hit.headers.get("content-security-policy")).toContain("default-src 'self'");
    await addPost(site, "en", "second", { title: "Second one" });
    const fresh = await site.call("GET", "/en/");
    expect(fresh.headers.get("x-cache")).toBeNull();
    expect(await html(fresh)).toContain("Second one");
  });

  it("answers an unknown address with the 404 page, a stored redirect or the missing slash", async () => {
    const site = await testSite();
    const missing = await site.call("GET", "/en/nothing-here/");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toContain("text/html");
    const slash = await site.call("GET", "/en/about");
    expect(slash.status).toBe(301);
    expect(slash.headers.get("location")).toBe("/en/about/");
    const made = await site.call("POST", "/api/admin/redirects", {
      cookie: site.cookie,
      body: { from: "/old-page/", to: "/en/", status: 301 },
    });
    expect(made.status).toBe(201);
    const moved = await site.call("GET", "/old-page/");
    expect(moved.status).toBe(301);
    expect(moved.headers.get("location")).toBe("/en/");
  });

  it("refuses file-like addresses and a slash redirect to another host before any query", async () => {
    const site = await testSite();
    site.platform.queries.length = 0;
    const probe = await site.call("GET", "/wp-login.php");
    expect(probe.status).toBe(404);
    expect(site.platform.queries).toHaveLength(0);
    const sneaky = await site.call("GET", `${ADMIN_ORIGIN}//evil.example/x`);
    expect(sneaky.status).toBe(404);
    expect(sneaky.headers.get("location")).toBeNull();
  });

  it("shows a category page with its posts, pages and tag filter", async () => {
    const site = await testSite();
    const cat = await addCategory(site, "en", "news");
    await addPost(site, "en", "in-news", { title: "Inside news", categoryId: cat.id });
    await addPost(site, "en", "elsewhere", { title: "Elsewhere" });
    const res = await site.call("GET", "/en/category/news/");
    expect(res.status).toBe(200);
    const body = await html(res);
    expect(body).toContain("Inside news");
    expect(body).not.toContain("Elsewhere");
    expect((await site.call("GET", "/en/category/news/2/")).status).toBe(404);
    expect((await site.call("GET", "/en/category/news/?tag=unknown")).status).toBe(404);
  });

  it("searches published posts only, never caches the answer and is rate limited", async () => {
    const site = await testSite(["en"], { limits: { public: { limit: 2, periodSeconds: 60 } } });
    await addPost(site, "en", "plumbing", { title: "Plumbing tips", text: "Water pipes" });
    await addPost(site, "en", "hidden", { title: "Plumbing draft", draft: true });
    const res = await site.call("GET", "/en/search/?q=plumbing");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await html(res);
    expect(body).toContain("Plumbing");
    expect(body).not.toContain("Plumbing draft");
    await site.call("GET", "/en/search/?q=pipes");
    const third = await site.call("GET", "/en/search/?q=pipes");
    expect(third.status).toBe(429);
  });

  it("switches the language with a cookie and only to a path on this site", async () => {
    const site = await testSite();
    const res = await site.call("GET", "/lang/fa?next=/fa/about/");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/fa/about/");
    expect(res.headers.get("set-cookie")).toMatch(/pw_lang=fa;.*HttpOnly/);
    const away = await site.call("GET", "/lang/fa?next=//evil.example/");
    expect(away.headers.get("location")).toBe("/fa/");
  });

  it("marks the language cookie Secure on an https site, also behind a proxy that speaks http to it", async () => {
    const site = await testSite();
    const proxied = await site.call("GET", `${ADMIN_ORIGIN.replace("https:", "http:")}/lang/fa`);
    expect(proxied.headers.get("set-cookie")).toMatch(/; Secure/);
    const local = await testSite(["en", "fa"], { admin: { siteOrigin: "http://localhost:3000" } });
    expect((await local.call("GET", "/lang/fa")).headers.get("set-cookie")).not.toMatch(/Secure/);
  });

  it("serves a stored media file with its own headers and no query", async () => {
    const site = await testSite();
    const key = "media/2026/01/01j00000000000000000000001.png";
    await site.platform.storage.put(key, new Uint8Array([1, 2, 3]).buffer, { contentType: "image/png" });
    site.platform.queries.length = 0;
    const res = await site.call("GET", `/${key}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(site.platform.queries).toHaveLength(0);
  });
});
