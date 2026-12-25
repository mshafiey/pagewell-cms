import { createPage, createPost, deleteForever, transitionPost, trashPost, updatePost } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { addPost, doc, type TestSite, testSite } from "../public/public.test-utils.js";
import { connectAiApp } from "../server.test-utils.js";

const SECRET_TEXT = "Unreleased artwork notes";

/** A draft post and a link to it, made the way the admin does. */
async function sharedDraft(site: TestSite, days?: number) {
  const post = await addPost(site, "en", "soon", { title: "Coming soon", draft: true, text: SECRET_TEXT });
  const res = await site.call("POST", "/api/admin/preview-links", {
    cookie: site.cookie,
    body: { kind: "post", id: post.id, locale: "en", ...(days && { days }) },
  });
  expect(res.status).toBe(201);
  const { link, path } = (await res.json()) as { link: { id: string }; path: string };
  return { post, link, path };
}

const guest = (site: TestSite, path: string) => site.call("GET", path, { origin: null });

async function expectPlain404(res: Response) {
  expect(res.status).toBe(404);
  expect(await res.text()).toBe("Not found");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
}

describe("guest preview link", () => {
  it("shows the current draft as the public page, with no-index, no-store and no-referrer", async () => {
    const site = await testSite(["en"]);
    const { post, path } = await sharedDraft(site);
    await updatePost(site.deps, site.owner, post.id, {
      translations: [{ locale: "en", title: "Coming soon", slug: "soon", body: doc("Edited after sharing") }],
    });
    const res = await guest(site, path);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Coming soon");
    expect(html).toContain("Edited after sharing");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("content-security-policy")).toMatch(/sandbox allow-same-origin$/);
  });

  it("never puts the draft in the page cache, the public site, the sitemap, the feed or search", async () => {
    const site = await testSite(["en"]);
    const { path } = await sharedDraft(site);
    await guest(site, path);
    await site.platform.background.settle();
    expect(site.platform.cache.entries.size).toBe(0);
    expect((await site.call("GET", "/en/soon/")).status).toBe(404);
    for (const feed of ["/sitemap-en.xml", "/rss-en.xml", "/en/search/?q=soon"]) {
      expect(await (await site.call("GET", feed)).text()).not.toContain("Coming soon");
    }
  });

  it("answers the same plain 404 for a wrong, malformed, expired or revoked link", async () => {
    const site = await testSite(["en"]);
    const short = await sharedDraft(site, 1);
    const token = short.path.split("/").pop() as string;
    const wrong = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    await expectPlain404(await guest(site, `/preview/draft/${wrong}`));
    await expectPlain404(await guest(site, "/preview/draft/short"));
    site.platform.clock.advance(24 * 60 * 60 * 1000);
    await expectPlain404(await guest(site, short.path));

    const other = await testSite(["en"]);
    const revoked = await sharedDraft(other);
    const del = await other.call("DELETE", `/api/admin/preview-links/${revoked.link.id}`, {
      cookie: other.cookie,
    });
    expect(del.status).toBe(200);
    await expectPlain404(await guest(other, revoked.path));
  });

  it("stops working when the draft is published, trashed or deleted", async () => {
    const site = await testSite(["en"]);
    const published = await sharedDraft(site);
    await transitionPost(site.deps, site.owner, published.post.id, { to: "published" });
    await expectPlain404(await guest(site, published.path));

    const other = await testSite(["en"]);
    const trashed = await sharedDraft(other);
    await trashPost(other.deps, other.owner, trashed.post.id);
    await expectPlain404(await guest(other, trashed.path));
    await deleteForever(other.deps, other.owner, "post", trashed.post.id);
    await expectPlain404(await guest(other, trashed.path));
  });

  it("shows the chosen translation of a draft, right to left in an RTL language and left to right in an LTR one", async () => {
    const site = await testSite(["en", "fa"]);
    const post = await createPost(site.deps, site.owner, {
      translations: [
        { locale: "en", title: "Spring show", slug: "spring", body: doc("English text") },
        { locale: "fa", title: "نمایشگاه بهار", slug: "spring-fa", body: doc("متن فارسی") },
      ],
    });
    const shown = async (locale: string) => {
      const res = await site.call("POST", "/api/admin/preview-links", {
        cookie: site.cookie,
        body: { kind: "post", id: post.id, locale },
      });
      const { path } = (await res.json()) as { path: string };
      return (await guest(site, path)).text();
    };
    const rtl = await shown("fa");
    expect(rtl).toContain('<html lang="fa" dir="rtl">');
    expect(rtl).toContain("نمایشگاه بهار");
    expect(rtl).not.toContain("English text");
    const ltr = await shown("en");
    expect(ltr).toContain('<html lang="en" dir="ltr">');
    expect(ltr).toContain("Spring show");
    expect(ltr).not.toContain("متن فارسی");
  });

  it("shows a draft page with the live site around it", async () => {
    const site = await testSite(["en"]);
    const blocks = [{ id: site.deps.ids.newId(), type: "hero", data: { heading: "Gallery opening" } }];
    const page = await createPage(site.deps, site.owner, {
      translations: [{ locale: "en", title: "Opening", slug: "opening", blocks }],
    });
    const res = await site.call("POST", "/api/admin/preview-links", {
      cookie: site.cookie,
      body: { kind: "page", id: page.id, locale: "en", days: 3 },
    });
    const { path } = (await res.json()) as { path: string };
    const shown = await guest(site, path);
    expect(shown.status).toBe(200);
    expect(await shown.text()).toContain("Gallery opening");
  });

  it("counts guest previews per address on the open limit", async () => {
    const site = await testSite(["en"], { limits: { open: { limit: 1, periodSeconds: 60 } } });
    const { path } = await sharedDraft(site);
    expect((await guest(site, path)).status).toBe(200);
    expect((await guest(site, path)).status).toBe(429);
  });

  it("draws a preview in at most 8 queries, and a malformed link in none", async () => {
    const site = await testSite(["en"]);
    const { path } = await sharedDraft(site);
    site.platform.queries.length = 0;
    await guest(site, path);
    expect(site.platform.queries.length).toBeLessThanOrEqual(8);
    site.platform.queries.length = 0;
    await guest(site, "/preview/draft/short");
    expect(site.platform.queries).toHaveLength(0);
  });

  it("keeps the secret and the draft out of the log", async () => {
    const site = await testSite(["en"]);
    const lines: string[] = [];
    site.platform.log = (_level, line) => lines.push(line);
    const { path } = await sharedDraft(site);
    await guest(site, path);
    await guest(site, `${path}x`);
    const token = path.split("/").pop() as string;
    expect(lines.join("\n")).not.toContain(token);
    expect(lines.join("\n")).not.toContain(SECRET_TEXT);
  });
});

describe("guest preview links in the admin API", () => {
  it("lists working links without their secret, and refuses a guest without a session", async () => {
    const site = await testSite(["en"]);
    const { post, path } = await sharedDraft(site);
    const list = await site.call("GET", `/api/admin/preview-links?kind=post&id=${post.id}`, {
      cookie: site.cookie,
    });
    const body = await list.text();
    expect(body).toContain(post.id);
    expect(body).not.toContain(path.split("/").pop() as string);
    expect((await site.call("GET", `/api/admin/preview-links?kind=post&id=${post.id}`)).status).toBe(401);
  });

  it("offers the AI no tool to make or list preview links", async () => {
    const site = await testSite(["en"]);
    const token = await connectAiApp(site.call, site.cookie);
    const rpc = (body: object) =>
      site.call("POST", "/mcp", { origin: null, headers: { authorization: `Bearer ${token}` }, body });
    await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25" } });
    const res = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const names = ((await res.json()) as { result: { tools: { name: string }[] } }).result.tools.map(
      (t) => t.name,
    );
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => /preview_link|share/i.test(n))).toEqual([]);
  });
});
