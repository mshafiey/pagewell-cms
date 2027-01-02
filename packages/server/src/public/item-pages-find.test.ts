import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { type TestSite, testSite } from "./public.test-utils.js";

// A list that visitors narrow by its address (ADR 0106): links keep the choice, nothing is stored, search engines get the plain list.

type Work = { title: string; status?: string };
const fields = {
  safeParse: (v: unknown) => {
    const { title, status } = (v ?? {}) as Partial<Work>;
    return typeof title === "string"
      ? { success: true as const, data: { title, ...(typeof status === "string" && { status }) } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
};
type Settings = { hideSold: boolean };
const settings = {
  safeParse: (v: unknown) => {
    const hideSold = (v as Partial<Settings> | null)?.hideSold;
    if (hideSold !== undefined && typeof hideSold !== "boolean")
      return { success: false as const, error: { issues: [{ path: ["hideSold"], message: "Yes or no" }] } };
    return { success: true as const, data: { hideSold: hideSold ?? false } };
  },
};

let work: ContentType<Work> | undefined;
const plugins = createPluginRegistry([
  definePlugin({
    id: "studio",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Studio", what: "Works.", adds: "work pages.", icon: "grid" },
    permissions: [
      { permission: "studio:edit", roles: ["owner", "editor"] },
      { permission: "studio:publish", roles: ["owner", "editor"] },
    ],
    settings,
    setup(ctx) {
      work = ctx.contentTypes.register({
        name: "work",
        label: "Works",
        fields,
        edit: "studio:edit",
        publish: "studio:publish",
        page: {
          base: "works",
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>{{item.title}}</h1>",
          list: {
            title: () => "Works",
            card: (item) => ({ title: item.data.title }),
            template: `<ul>{{#items}}<li>{{title}}</li>{{/items}}</ul>{{#find.kinds}}<a href="{{url}}">{{name}} ({{count}})</a>{{/find.kinds}}<i>{{find.now}}</i>{{>pw.pager}}`,
            perPage: 2,
            find: {
              params: ["status", "sort"],
              choose({ asked: { status, sort } }) {
                const known = status === "sold" || status === "free" ? status : undefined;
                const az = sort === "title";
                return {
                  chosen: { ...(az && { sort: "title" }), ...(known && { status: known }) },
                  ...(known && { where: [{ field: "status", equals: known }] }),
                  ...(az && { order: { field: "title", direction: "asc" } }),
                };
              },
              async more({ read, locale, itemLocale, filter, chosen }) {
                const kinds = await read.values({ id: "studio:work" }, itemLocale, "status", filter);
                return {
                  now: chosen.status ?? "",
                  kinds: kinds.map((k) => ({
                    name: k.value,
                    count: k.count,
                    url: `/${locale}/works/?status=${k.value}`,
                  })),
                };
              },
            },
          },
          filter: ({ settings: read }) => (read(settings).hideSold ? { field: "status", not: "sold" } : null),
          sitemap: true,
          search: (data) => ({ title: data.title, text: `Painting ${data.title}` }),
        },
      });
    },
  }),
]);

async function addWork(s: TestSite, slug: string, data: Work) {
  const made = await saveItemDraft(s.deps, s.owner, work as ContentType<Work>, { locale: "en", slug, data });
  await publishItem(s.deps, s.owner, work as ContentType<Work>, made.id);
}

async function studioSite(options: Parameters<typeof testSite>[1] = {}) {
  const s = await testSite(["en", "fa"], { plugins, ...options });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { studio: "on" } } });
  await addWork(s, "sea", { title: "Sea", status: "sold" });
  await addWork(s, "sky", { title: "Sky", status: "sold" });
  await addWork(s, "hill", { title: "Hill" });
  return s;
}

const hideSold = (s: TestSite, on: boolean) =>
  s.call("PUT", "/api/admin/plugins/studio/settings", { cookie: s.cookie, body: { hideSold: on } });

const text = async (s: TestSite, path: string) => (await s.call("GET", path)).text();
const titles = (html: string) => [...html.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);

describe("public site: a list a visitor narrows", () => {
  it("shows what was chosen, with the numbers, and keeps the choice in its links", async () => {
    const s = await studioSite();
    await addWork(s, "moon", { title: "Moon", status: "sold" });
    const first = await text(s, "/en/works/?sort=title&status=sold");
    expect(titles(first)).toEqual(["Moon", "Sea"]);
    expect(first).toContain('<a href="/en/works/?status=sold">sold (3)</a>');
    expect(first).toContain("<i>sold</i>");
    expect(first).toContain('href="/en/works/2/?status=sold&amp;sort=title"');
    expect(titles(await text(s, "/en/works/2/?status=sold&sort=title"))).toEqual(["Sky"]);
    expect((await s.call("GET", "/en/works/3/?status=sold")).status).toBe(404);
    expect(await text(s, "/en/works/2/?status=sold")).toMatch(/\/fa\/works\/\?status=sold/);
  });

  it("is closed for search engines and names the plain list", async () => {
    const s = await studioSite();
    const html = await text(s, "/en/works/?status=sold");
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(html).toMatch(/rel="canonical" href="[^"?]*\/en\/works\/"/);
    expect(await text(s, "/en/works/")).not.toContain("noindex");
  });

  it("is never stored, and never takes the place of the stored plain list", async () => {
    const s = await studioSite();
    const plain = await text(s, "/en/works/");
    const chosen = await s.call("GET", "/en/works/?status=sold");
    expect(chosen.headers.get("cache-control")).toBe("no-store");
    expect(chosen.headers.get("x-cache")).toBeNull();
    expect(titles(await chosen.text())).not.toContain("Hill");
    const again = await s.call("GET", "/en/works/?utm_source=x");
    expect(again.headers.get("x-cache")).toBe("hit");
    expect(await again.text()).toBe(plain);
  });

  it("keeps the choice when the last slash is missing", async () => {
    const s = await studioSite();
    const res = await s.call("GET", "/en/works?status=sold&x=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/en/works/?status=sold&x=1");
  });

  it("is not mixed up with the stored list of an oddly written address", async () => {
    const s = await studioSite();
    await text(s, "/en/w%6Frks/");
    expect(titles(await text(s, "/en/w%6Frks/?status=sold"))).not.toContain("Hill");
  });

  it("shows the plain list for a value it does not know, and nothing of it on the page", async () => {
    const s = await studioSite();
    const html = await text(s, "/en/works/?status=%3Cscript%3Ezz");
    expect(titles(html)).toHaveLength(2);
    expect(html).not.toContain("zz");
    expect(html).toContain('href="/en/works/2/"');
  });

  it("can find nothing, with a page that says so by its number", async () => {
    const s = await studioSite();
    const res = await s.call("GET", "/en/works/?status=free");
    expect(res.status).toBe(200);
    expect(titles(await res.text())).toEqual([]);
  });

  it("never finds what the page's own filter hides, not in the numbers either", async () => {
    const s = await studioSite();
    await hideSold(s, true);
    const html = await text(s, "/en/works/?status=sold");
    expect(titles(html)).toEqual([]);
    expect(html).not.toContain("sold (");
  });

  it("has a limit for each visitor, which the plain list does not use up", async () => {
    const s = await studioSite({ limits: { public: { limit: 2, periodSeconds: 60 } } });
    const status = async (path: string) => (await s.call("GET", path)).status;
    for (let i = 0; i < 4; i++) expect(await status("/en/works/")).toBe(200);
    expect(await status("/en/works/?status=sold")).toBe(200);
    expect(await status("/en/works/?status=free")).toBe(200);
    expect(await status("/en/works/?status=sold")).toBe(429);
    expect(await status("/en/w%6Frks/?status=sold")).toBe(429);
    expect(await status("/en/works/")).toBe(200);
  });

  it("counts the whole list once for all its pages and choices, until the published site changes", async () => {
    const s = await studioSite();
    await addWork(s, "moon", { title: "Moon", status: "sold" });
    const counted = async (path: string) => {
      s.platform.queries.length = 0;
      const html = await text(s, path);
      return { html, groups: s.platform.queries.filter((q) => /group by/i.test(q)).length };
    };
    expect((await counted("/en/works/")).groups).toBe(1);
    expect((await counted("/en/works/2/")).groups).toBe(0);
    const chosen = await counted("/en/works/?status=sold");
    expect(chosen.groups).toBe(0);
    expect(chosen.html).toContain("sold (3)");
    await addWork(s, "lake", { title: "Lake", status: "sold" });
    const changed = await counted("/en/works/?status=sold");
    expect(changed.groups).toBe(1);
    expect(changed.html).toContain("sold (4)");
  });

  it("looks for the items of a choice once for all its pages, until the published site changes", async () => {
    const s = await studioSite();
    await addWork(s, "moon", { title: "Moon", status: "sold" });
    // A search for the choice reads the published data of every item; the page itself asks by id.
    const searched = async (path: string) => {
      s.platform.queries.length = 0;
      const found = titles(await text(s, path));
      return { found, searches: s.platform.queries.filter((q) => /json_extract/i.test(q)).length };
    };
    const [first, second] = ["/en/works/?status=sold&sort=title", "/en/works/2/?status=sold&sort=title"];
    await text(s, "/en/works/"); // the numbers of the filters
    expect(await searched(first)).toEqual({ found: ["Moon", "Sea"], searches: 1 });
    expect(await searched(second)).toEqual({ found: ["Sky"], searches: 0 });
    expect(await searched(first)).toEqual({ found: ["Moon", "Sea"], searches: 0 });
    await addWork(s, "lake", { title: "Lake", status: "sold" });
    expect((await searched(first)).found).toEqual(["Lake", "Moon"]);
    expect(await searched(second)).toEqual({ found: ["Sea", "Sky"], searches: 0 });
  });

  it("does not keep a choice that finds nothing: anybody could fill the store with them", async () => {
    const s = await studioSite();
    const kept = () =>
      [...s.platform.cache.entries.keys()].filter((key) => decodeURIComponent(key).includes('"chosen"'));
    await text(s, "/en/works/?status=free");
    expect(kept()).toHaveLength(0);
    await text(s, "/en/works/?status=sold");
    expect(kept()).toHaveLength(1);
  });

  it("asks crawlers to stay out of narrowed lists, and only of those", async () => {
    const robots = await text(await studioSite(), "/robots.txt");
    expect(robots).toContain("User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /*/works/*?*status=\n");
    expect(robots).toContain("Disallow: /*/works/*?*sort=\n");
    expect(robots).toMatch(/User-agent: OAI-SearchBot\nAllow: \/\nDisallow: \/\*\/works\//);
    expect(robots).toMatch(/User-agent: GPTBot\nDisallow: \/\n\n/);
  });
});
