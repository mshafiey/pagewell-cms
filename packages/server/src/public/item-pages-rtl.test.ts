import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import type { Locale } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { type TestSite, testSite } from "./public.test-utils.js";

// Plugin item pages in a right-to-left and a left-to-right language (ADR 0042), and items that hold
// every language (`itemLocale: "main"`).

/** The site's languages: the main one (left to right) and a right-to-left one. */
const [MAIN, RTL] = ["en", "fa"] as const satisfies readonly Locale[];

type Place = { name: string };
type Person = { names: Partial<Record<Locale, string>> };
const parser = <T>(ok: (v: Record<string, unknown>) => boolean) => ({
  safeParse: (v: unknown) =>
    typeof v === "object" && v !== null && ok(v as Record<string, unknown>)
      ? { success: true as const, data: v as T }
      : { success: false as const, error: { issues: [{ path: [], message: "Invalid" }] } },
});

/** Each language's list title: every language the test site uses. */
const PLACES: Record<typeof MAIN | typeof RTL, string> = { en: "Places", fa: "مکان‌ها" };
const nameIn = (p: Person, locale: Locale) => p.names[locale] ?? p.names[MAIN] ?? "";

let place: ContentType<Place> | undefined;
let person: ContentType<Person> | undefined;
const plugins = createPluginRegistry([
  definePlugin({
    id: "atlas",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Atlas", what: "Places and people.", adds: "pages.", icon: "grid" },
    permissions: [
      { permission: "atlas:edit", roles: ["owner", "editor"] },
      { permission: "atlas:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const perms = { edit: "atlas:edit", publish: "atlas:publish" } as const;
      place = ctx.contentTypes.register({
        ...{
          name: "place",
          label: "Places",
          fields: parser<Place>((v) => typeof v.name === "string"),
          ...perms,
        },
        page: {
          base: "places",
          view: ({ item }) => ({ title: item.data.name, data: { name: item.data.name } }),
          template: `<h1 class="atlas-name">{{item.name}}</h1>`,
          list: {
            title: (locale) => PLACES[locale as keyof typeof PLACES],
            card: (item) => ({ name: item.data.name }),
            template: `<h1>{{list.title}}</h1><ul>{{#items}}<li><a href="{{url}}">{{name}}</a></li>{{/items}}</ul>`,
          },
          search: (data) => ({ title: data.name, text: data.name }),
        },
      });
      person = ctx.contentTypes.register({
        ...{
          name: "person",
          label: "People",
          fields: parser<Person>((v) => typeof v.names === "object"),
          ...perms,
        },
        page: {
          base: "people",
          itemLocale: "main",
          view: ({ item, locale }) => ({
            title: nameIn(item.data, locale),
            data: { name: nameIn(item.data, locale) },
          }),
          template: `<h1 class="atlas-person">{{item.name}}</h1>`,
          sitemap: true,
          search: (data, locale) => ({ title: nameIn(data, locale), text: nameIn(data, locale) }),
        },
      });
    },
  }),
]);

async function add<T>(s: TestSite, type: ContentType<T> | undefined, locale: Locale, slug: string, data: T) {
  const t = type as ContentType<T>;
  const made = await saveItemDraft(s.deps, s.owner, t, { locale, slug, data });
  await publishItem(s.deps, s.owner, t, made.id);
}

async function atlasSite() {
  const s = await testSite([MAIN, RTL], { plugins });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { atlas: "on" } } });
  return s;
}

const page = async (s: TestSite, path: string) => {
  const res = await s.call("GET", path);
  expect(res.status).toBe(200);
  return res.text();
};

describe("plugin item pages in both directions", () => {
  it("draws an item of the right-to-left language in its language and direction", async () => {
    const s = await atlasSite();
    await add(s, place, RTL, "tehran", { name: "تهران" });
    await add(s, place, MAIN, "paris", { name: "Paris" });
    const rtl = await page(s, `/${RTL}/places/tehran/`);
    expect(rtl).toContain(`<html lang="${RTL}" dir="rtl">`);
    expect(rtl).toContain('<h1 class="atlas-name">تهران</h1>');
    const ltr = await page(s, `/${MAIN}/places/paris/`);
    expect(ltr).toContain(`<html lang="${MAIN}" dir="ltr">`);
    expect(ltr).toContain('<h1 class="atlas-name">Paris</h1>');
  });

  it("lists each language's own items under that language's title", async () => {
    const s = await atlasSite();
    await add(s, place, RTL, "tehran", { name: "تهران" });
    await add(s, place, MAIN, "paris", { name: "Paris" });
    const rtl = await page(s, `/${RTL}/places/`);
    expect(rtl).toContain(`dir="rtl"`);
    expect(rtl).toContain(`<h1>${PLACES.fa}</h1>`);
    expect(rtl).toContain(`<a href="/${RTL}/places/tehran/">تهران</a>`);
    expect(rtl).not.toContain("Paris");
  });

  it("finds a right-to-left item in that language's search, linked to its page", async () => {
    const s = await atlasSite();
    await add(s, place, RTL, "tehran", { name: "تهران" });
    const html = await page(s, `/${RTL}/search/?q=${encodeURIComponent("تهران")}`);
    expect(html).toContain(`href="/${RTL}/places/tehran/"`);
  });

  it("serves an item of every language at the same slug in each language, with its words", async () => {
    const s = await atlasSite();
    await add(s, person, MAIN, "hafez", { names: { en: "Hafez", fa: "حافظ" } });
    const rtl = await page(s, `/${RTL}/people/hafez/`);
    expect(rtl).toContain(`dir="rtl"`);
    expect(rtl).toContain('<h1 class="atlas-person">حافظ</h1>');
    expect(rtl).toMatch(new RegExp(`hreflang="${MAIN}" href="[^"]*/${MAIN}/people/hafez/"`));
    expect(await page(s, `/${MAIN}/people/hafez/`)).toContain('<h1 class="atlas-person">Hafez</h1>');
    expect(await page(s, `/sitemap-${RTL}.xml`)).toContain(`/${RTL}/people/hafez/</loc>`);
    const found = await page(s, `/${RTL}/search/?q=${encodeURIComponent("حافظ")}`);
    expect(found).toContain(`href="/${RTL}/people/hafez/"`);
  });
});
