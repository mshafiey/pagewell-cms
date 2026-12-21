import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { type TestSite, testSite } from "./public.test-utils.js";

// A list filter from the plugin's settings (ADR 0046): hidden items leave the list, their pages, the sitemap
// and site search.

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
            template: `<ul>{{#items}}<li>{{title}}</li>{{/items}}</ul>{{>pw.pager}}`,
            perPage: 2,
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

async function studioSite() {
  const s = await testSite(["en", "fa"], { plugins });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { studio: "on" } } });
  await addWork(s, "sea", { title: "Sea", status: "sold" });
  await addWork(s, "sky", { title: "Sky", status: "sold" });
  await addWork(s, "hill", { title: "Hill" });
  return s;
}

const hideSold = (s: TestSite, on: boolean) =>
  s.call("PUT", "/api/admin/plugins/studio/settings", { cookie: s.cookie, body: { hideSold: on } });

describe("public site: a plugin list filter from a setting", () => {
  it("shows every published item while the setting is off", async () => {
    const s = await studioSite();
    const list = await (await s.call("GET", "/en/works/")).text();
    expect(list.match(/<li>/g)).toHaveLength(2);
    expect(list).toContain('href="/en/works/2/"');
    expect((await s.call("GET", "/en/works/sea/")).status).toBe(200);
  });

  it("hides sold items from the list, the pager, their pages and the sitemap once the setting is on", async () => {
    const s = await studioSite();
    await s.call("GET", "/en/works/");
    expect((await hideSold(s, true)).status).toBe(200);
    const list = await (await s.call("GET", "/en/works/")).text();
    expect(list).toContain("<li>Hill</li>");
    expect(list).not.toContain("Sea");
    expect(list).not.toContain('href="/en/works/2/"');
    expect((await s.call("GET", "/en/works/2/")).status).toBe(404);
    expect((await s.call("GET", "/en/works/sea/")).status).toBe(404);
    const sitemap = await (await s.call("GET", "/sitemap-en.xml")).text();
    expect(sitemap).toMatch(/\/en\/works\/hill\/<\/loc><lastmod>\d{4}-/);
    expect(sitemap).not.toContain("/en/works/sea/");
  });

  it("keeps hidden items out of site search, and finds them again when the setting is off", async () => {
    const s = await studioSite();
    const found = async () =>
      (await (await s.call("GET", "/en/search/?q=Painting")).text()).match(/\/en\/works\/\w+\//g);
    expect(await found()).toHaveLength(3);
    await hideSold(s, true);
    expect(await found()).toEqual(["/en/works/hill/"]);
    await hideSold(s, false);
    expect(await found()).toHaveLength(3);
  });
});
