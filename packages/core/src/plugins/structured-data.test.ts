import type { Settings } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../modules/settings/settings.defaults.js";
import type { PluginContext, PluginDefinition } from "./contract.js";
import { checkItemPage } from "./item-pages.js";
import { tiny } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { postStructuredData } from "./structured-data.js";

const sectionOf = {
  safeParse: (v: unknown) => ({
    success: true as const,
    data: { section: (v as { section?: string })?.section ?? "News" },
  }),
};
const withData = (id: string, setup: (ctx: PluginContext) => void): PluginDefinition => ({
  ...tiny(id),
  settings: sectionOf,
  setup,
});

createPluginRegistry([
  withData("sdbroken", (ctx) =>
    ctx.structuredData.posts(() => {
      throw new Error("broken");
    }),
  ),
  withData("sdnews", (ctx) =>
    ctx.structuredData.posts(({ settings, fields }) => ({
      "@type": "NewsArticle",
      articleSection: settings(sectionOf).section,
      ...(typeof fields?.note === "string" && { correction: fields.note }),
    })),
  ),
]);

const on = (plugins: Record<string, "on">): Settings => ({
  ...DEFAULT_SETTINGS,
  plugins,
  pluginSettings: { sdnews: { section: "Local" } },
});
const call = {
  post: {
    id: "P1",
    title: "Storm",
    summary: null,
    publishedAt: "2026-12-20",
    authorName: null,
    categorySlug: null,
    tags: [],
  },
  locale: "en" as const,
  url: "https://example.com/en/storm/",
  postFields: {},
};

describe("plugin structured data for posts", () => {
  it("comes from the first plugin that is on and gives a node, with its parsed settings", () => {
    expect(postStructuredData(on({}), call)).toBeUndefined();
    expect(postStructuredData(on({ sdnews: "on" }), call)).toEqual({
      "@type": "NewsArticle",
      articleSection: "Local",
    });
  });

  it("gives each plugin only its own fields of the live post", () => {
    const postFields = { sdnews: { note: "Date fixed." }, sdbroken: { note: "Not yours." } };
    expect(postStructuredData(on({ sdnews: "on" }), { ...call, postFields })).toEqual({
      "@type": "NewsArticle",
      articleSection: "Local",
      correction: "Date fixed.",
    });
  });

  it("drops a plugin that throws, and says so", () => {
    const refused: string[] = [];
    const node = postStructuredData(on({ sdbroken: "on", sdnews: "on" }), call, (id) => refused.push(id));
    expect(node?.["@type"]).toBe("NewsArticle");
    expect(refused).toEqual(["sdbroken"]);
  });

  it("refuses at start a second maker and one that is not a function", () => {
    let n = 0;
    const make = (setup: (ctx: PluginContext) => void) => () =>
      createPluginRegistry([withData(`sdbad${++n}`, setup)]);
    const node = () => null;
    expect(
      make((ctx) => {
        ctx.structuredData.posts(node);
        ctx.structuredData.posts(node);
      }),
    ).toThrow();
    expect(make((ctx) => ctx.structuredData.posts("x" as never))).toThrow(/takes a function/);
    const page = { base: "bad", view: () => null, template: "<p></p>", structuredData: "x" };
    expect(() => checkItemPage("bad", page as never)).toThrow(/structuredData is not a function/);
  });
});
