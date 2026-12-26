import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  type ItemSearchCall,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { beforeEach, describe, expect, it } from "vitest";
import { type TestSite, testSite } from "./public.test-utils.js";

// An app keeps single pages from search engines (ADR 0103): visitors see them, robots are told not to.

type Work = { title: string };
const fields = {
  safeParse: (v: unknown) => ({ success: true as const, data: v as Work }),
};
const NOINDEX = '<meta name="robots" content="noindex">';
let work: ContentType<Work> | undefined;
let calls: ItemSearchCall[];
let check: (call: ItemSearchCall) => Promise<readonly string[]>;

const plugins = createPluginRegistry([
  definePlugin({
    id: "studio",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Studio", what: "Works.", adds: "work pages.", icon: "grid" },
    permissions: [
      { permission: "studio:edit", roles: ["owner"] },
      { permission: "studio:publish", roles: ["owner"] },
    ],
    setup(ctx) {
      work = ctx.contentTypes.register({
        name: "work",
        label: "Works",
        fields,
        edit: "studio:edit",
        publish: "studio:publish",
        page: {
          base: "works",
          itemLocale: "main",
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>{{item.title}}</h1>",
          closedForSearch: (call) => {
            calls.push(call);
            return check(call);
          },
        },
      });
    },
  }),
]);

let s: TestSite;
const page = (path: string) => s.call("GET", path);

beforeEach(async () => {
  calls = [];
  // "sea" has no text in Persian yet.
  check = async ({ locale }) => (locale === "fa" ? ["sea"] : []);
  s = await testSite(["en", "fa"], { plugins });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { studio: "on" } } });
  for (const slug of ["sea", "hill"]) {
    const type = work as ContentType<Work>;
    const made = await saveItemDraft(s.deps, s.owner, type, { locale: "en", slug, data: { title: slug } });
    await publishItem(s.deps, s.owner, type, made.id);
  }
});

describe("public site: pages an app closes for search engines", () => {
  it("shows a closed page to visitors and marks it noindex, in that language only", async () => {
    const closed = await page("/fa/works/sea/");
    expect(closed.status).toBe(200);
    const html = await closed.text();
    expect(html).toContain("<h1>sea</h1>");
    expect(html).toContain(NOINDEX);
    expect(await (await page("/en/works/sea/")).text()).not.toContain(NOINDEX);
    expect(await (await page("/fa/works/hill/")).text()).not.toContain(NOINDEX);
    expect(calls[0]).toMatchObject({ locale: "fa", locales: ["en", "fa"], slug: "sea" });
  });

  it("leaves a closed page out of that language's sitemap", async () => {
    const fa = await (await page("/sitemap-fa.xml")).text();
    expect(fa).toContain("/fa/works/hill/");
    expect(fa).not.toContain("/fa/works/sea/");
    expect(calls[0]).not.toHaveProperty("slug");
    expect(await (await page("/sitemap-en.xml")).text()).toContain("/en/works/sea/");
  });

  it("closes the page when the check fails, and does not keep that answer", async () => {
    check = () => Promise.reject(new Error("no database"));
    const failed = await page("/en/works/hill/");
    expect(failed.status).toBe(200);
    expect(failed.headers.get("cache-control")).toBe("no-store");
    expect(await failed.text()).toContain(NOINDEX);
    expect((await page("/sitemap-en.xml")).status).toBe(500);
    await s.platform.background.settle();
    check = async () => [];
    expect(await (await page("/en/works/hill/")).text()).not.toContain(NOINDEX);
    expect(await (await page("/sitemap-en.xml")).text()).toContain("/en/works/hill/");
  });
});
