import { describe, expect, it } from "vitest";
import type { PluginContext, PluginItemPage } from "./contract.js";
import { findItemPage } from "./item-pages.js";
import { titled, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

// Public pages of plugin content types (ADR 0042): the checks at start.

const page = (extra: Partial<PluginItemPage<unknown>> = {}): PluginItemPage<unknown> => ({
  base: "shelves",
  view: () => ({ title: "A shelf", data: {} }),
  template: "<h1>{{item.title}}</h1>",
  ...extra,
});

const typeWith = (ctx: PluginContext, name: string, p: PluginItemPage<unknown>) =>
  ctx.contentTypes.register({
    name,
    label: "Shelves",
    fields: titled,
    edit: "posts:edit",
    publish: "posts:publish",
    page: p,
  });

const pluginWith = (id: string, ...pages: PluginItemPage<unknown>[]) =>
  withSetup(id, (ctx) => {
    for (const [i, p] of pages.entries()) typeWith(ctx, `type-${i}`, p);
  });

describe("plugin item pages: registry checks", () => {
  it("finds a content type by the base of its pages", () => {
    const registry = createPluginRegistry([pluginWith("pagesa", page())]);
    expect(findItemPage(registry, "shelves")?.type.id).toBe("pagesa:type-0");
    expect(findItemPage(registry, "other")).toBeUndefined();
  });

  it("refuses a base with unsafe characters", () => {
    for (const base of ["Shelves", "she lves", "a/b", "../x", "", "-x", "x".repeat(41), "%2e"])
      expect(() => createPluginRegistry([pluginWith("pagesb", page({ base }))])).toThrow(/invalid page base/);
  });

  it("refuses a core address word as a base", () => {
    for (const base of ["category", "search", "api", "media"])
      expect(() => createPluginRegistry([pluginWith("pagesc", page({ base }))])).toThrow(/core address/);
  });

  it("refuses two content types of one plugin with the same base", () => {
    expect(() => createPluginRegistry([pluginWith("pagesd", page(), page())])).toThrow(
      /shelves is already used by pagesd:type-0/,
    );
  });

  it("refuses a base another plugin already uses", () => {
    expect(() => createPluginRegistry([pluginWith("pagese", page()), pluginWith("pagesf", page())])).toThrow(
      /Plugin pagesf: page base shelves is already used by pagese:type-0/,
    );
  });

  it("refuses a template that does not parse and CSS with a physical side", () => {
    expect(() => createPluginRegistry([pluginWith("pagesg", page({ template: "{{#open}}" }))])).toThrow(
      /item-shelves/,
    );
    expect(() =>
      createPluginRegistry([pluginWith("pagesh", page({ css: ".x { margin-left: 1px; }" }))]),
    ).toThrow(/logical properties/);
  });

  it("refuses a list page of more than 50 items or with a broken template", () => {
    const list = { title: () => "Shelves", card: () => ({}), template: "<ul></ul>" };
    expect(() =>
      createPluginRegistry([pluginWith("pagesi", page({ list: { ...list, perPage: 51 } }))]),
    ).toThrow(/perPage/);
    expect(() =>
      createPluginRegistry([pluginWith("pagesj", page({ list: { ...list, template: "{{/x}}" } }))]),
    ).toThrow(/items-shelves/);
  });

  it("refuses a feed entry that is not a function", () => {
    const feed = { title: "Shelves" } as never;
    expect(() => createPluginRegistry([pluginWith("pagesk", page({ feed }))])).toThrow(
      /feed is not a function/,
    );
  });
});
