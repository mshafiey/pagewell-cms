import { createPluginRegistry } from "@pagewell/core/plugins";
import { plainText } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { faq } from "./faq-example.test-utils.js";
import { definePlugin, type PluginItemPage } from "./index.js";
import { checkSeo, testPlugin } from "./testing.js";

// The always-on SEO rules for plugin pages (ADR 0058): checkSeo in every plugin's tests, and the start checks.

const Work = z.strictObject({ title: plainText(200), note: plainText(400).optional() });
type Work = z.infer<typeof Work>;

const studio = (id: string, page: Partial<PluginItemPage<Work>>, samples = true) =>
  definePlugin({
    id,
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Studio", what: "Works.", adds: "work pages.", icon: "grid" },
    permissions: [],
    setup(ctx) {
      const work = ctx.contentTypes.register({
        name: "work",
        label: "Works",
        fields: Work,
        edit: "posts:edit",
        publish: "posts:publish",
        page: {
          base: `${id}-works`,
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>{{item.title}}</h1>",
          ...page,
        },
      });
      const one = (title: string) => ({ slug: "sea", data: { title } });
      if (samples) ctx.samples.add(work, [{ en: one("Sea"), fa: one("دریا"), de: one("See") }]);
    },
  });

/** Each work's description is the title of the other work: its view reads a related published item. */
const paired = definePlugin({
  id: "seopair",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Pairs", what: "Works.", adds: "work pages.", icon: "grid" },
  permissions: [],
  setup(ctx) {
    const work = ctx.contentTypes.register({
      name: "work",
      label: "Works",
      fields: Work,
      edit: "posts:edit",
      publish: "posts:publish",
      page: {
        base: "pair-works",
        view: async ({ item, locale, read }) => {
          const other = await read.item(work, locale, item.slug === "sea" ? "hill" : "sea");
          const description = other && `Next to ${other.data.title}`;
          return { title: item.data.title, ...(description && { description }), data: {} };
        },
        template: "<h1>{{item.title}}</h1>",
      },
    });
    const one = (slug: string, title: string) => ({ slug, data: { title } });
    const both = (slug: string, title: string) => ({
      en: one(slug, title),
      fa: one(slug, title),
      de: one(slug, title),
    });
    ctx.samples.add(work, [both("sea", "Sea"), both("hill", "Hill")]);
  },
});

describe("checkSeo", () => {
  it("loads the samples as published items first, so a view that reads a related item finds it", async () => {
    expect(await checkSeo(await testPlugin(paired))).toEqual([]);
  });

  it("passes the example plugin", async () => {
    expect(await checkSeo(await testPlugin(faq))).toEqual([]);
  });

  it("names each page and language without a description, with a long title or broken structured data", async () => {
    const t = await testPlugin(
      studio("seoa", {
        view: ({ item }) => ({ title: item.data.title.repeat(30), data: {} }),
        structuredData: () => ({ "@type": "VisualArtwork", url: "javascript:alert(1)" }),
      }),
    );
    const problems = await checkSeo(t);
    expect(problems).toContain(
      "seoa-works/sea (fa): no description (search results would show a random part of the page)",
    );
    expect(problems).toContain("seoa-works/sea (en): title must be 1 to 70 characters");
    expect(problems).toContain("seoa-works/sea (de): structured data throws or is not valid");
  });

  it("asks for samples to check", async () => {
    const t = await testPlugin(studio("seob", {}, false));
    expect(await checkSeo(t)).toEqual(["seob-works: no samples to check (samples.add)"]);
  });
});

describe("the sitemap rule at start", () => {
  it("lists pages by default, and leaves them out only with a reason", () => {
    expect(() => createPluginRegistry([studio("seoc", {})])).not.toThrow();
    expect(() =>
      createPluginRegistry([studio("seod", { sitemap: { off: "Each work repeats its gallery page." } })]),
    ).not.toThrow();
    expect(() => createPluginRegistry([studio("seoe", { sitemap: false as never })])).toThrow(/sitemap/);
    expect(() => createPluginRegistry([studio("seof", { sitemap: { off: "no" } })])).toThrow(/sitemap/);
  });
});
