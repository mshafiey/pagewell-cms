import { beforeAll, describe, expect, it } from "vitest";
import { addCategory, addPage, addPost, type TestSite, testSite } from "./public.test-utils.js";

// The biggest site we plan for, and the query budget of every public page on it: a page drawn from
// scratch (not from the page cache) must stay well under the platform's per-request limit.

const MAX_QUERIES = 50;
const LOCALES = ["en", "fa"] as const;
const POSTS_PER_LOCALE = 150;
const PAGES_PER_LOCALE = 20;
const CATEGORIES_PER_LOCALE = 12;

let site: TestSite;

beforeAll(async () => {
  site = await testSite([...LOCALES]);
  for (const locale of LOCALES) {
    const cats = [];
    for (let i = 0; i < CATEGORIES_PER_LOCALE; i++)
      cats.push(await addCategory(site, locale, `${locale}-topic-${i}`));
    for (let i = 0; i < PAGES_PER_LOCALE; i++) await addPage(site, locale, `${locale}-page-${i}`);
    for (let i = 0; i < POSTS_PER_LOCALE; i++) {
      const categoryId = cats[i % cats.length]?.id;
      await addPost(site, locale, `${locale}-post-${i}`, {
        title: `Post number ${i}`,
        ...(categoryId && { categoryId }),
      });
    }
  }
}, 120_000);

const ADDRESSES = [
  "/en/",
  "/fa/",
  "/en/en-post-7/",
  "/en/en-page-3/",
  "/en/category/en-topic-1/",
  "/en/category/en-topic-1/2/",
  "/en/search/?q=number",
  "/en/no-such-address/",
  "/sitemap.xml",
  "/sitemap-en.xml",
  "/rss-fa.xml",
  "/llms.txt",
  "/robots.txt",
];

describe("query budget on the biggest site", () => {
  for (const path of ADDRESSES) {
    it(`draws ${path} in under ${MAX_QUERIES} queries`, async () => {
      site.platform.queries.length = 0;
      const res = await site.call("GET", path);
      expect(res.status).toBeLessThan(500);
      expect(res.headers.get("x-cache")).toBeNull();
      expect(site.platform.queries.length).toBeLessThan(MAX_QUERIES);
    });
  }

  it("answers a cached page with one query", async () => {
    await site.call("GET", "/en/en-post-9/");
    await site.platform.background.settle();
    site.platform.queries.length = 0;
    const hit = await site.call("GET", "/en/en-post-9/");
    expect(hit.headers.get("x-cache")).toBe("hit");
    expect(site.platform.queries).toHaveLength(1);
  });
});
