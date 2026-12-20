import { STARTER_LIVE } from "@pagewell/render";
import { describe, expect, it } from "vitest";
import { parseBlocks } from "../blocks/registry.js";
import { themeWithBlocks } from "./blocks.js";
import type { PluginBlock } from "./contract.js";
import { withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

// Like a Zod object: keeps only the fields it knows.
const titled = {
  safeParse: (v: unknown) => {
    const title = (v as { title?: unknown } | null)?.title;
    return typeof title === "string"
      ? { success: true as const, data: { title } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
};

const bar: PluginBlock<{ title: string }> = {
  name: "bar",
  label: "Bar",
  description: "A thin bar with one line of news.",
  fields: titled,
  sample: { title: "Road closed today" },
  template: `<aside class="bar">{{title}}</aside>`,
  css: ".bar { padding-inline-start: 1rem; }",
};
const withBlock = (id: string, block: Partial<PluginBlock<{ title: string }>> = {}) =>
  withSetup(id, (ctx) => ctx.blocks.add({ ...bar, ...block }));

createPluginRegistry([withBlock("blocky")]);
const ID = "01J000000000000000000000B1";

describe("plugin blocks", () => {
  it("are checked by the plugin's schema when a page is saved", () => {
    const ok = parseBlocks([{ id: ID, type: "blocky-bar", data: { title: "Now" } }]);
    expect(ok).toMatchObject({ ok: true, blocks: [{ type: "blocky-bar", data: { title: "Now" } }] });
    const bad = parseBlocks([{ id: ID, type: "blocky-bar", data: {} }]);
    expect(bad.ok ? [] : bad.issues).toEqual([expect.objectContaining({ path: "data.title" })]);
  });

  it("refuse unknown fields for the AI, as core blocks do", () => {
    const res = parseBlocks([{ id: ID, type: "blocky-bar", data: { title: "Now", color: "red" } }], {
      strict: true,
    });
    expect(res.ok ? [] : res.issues).toEqual([expect.objectContaining({ path: "data.color" })]);
  });

  it("join the theme only while their plugin is on; the theme's own file wins", () => {
    expect(themeWithBlocks(STARTER_LIVE, {})).toBe(STARTER_LIVE);
    const on = themeWithBlocks(STARTER_LIVE, { blocky: "on" });
    expect(on.files["section-blocky-bar.html"]).toContain('class="bar"');
    expect(on.files["theme.css"]).toMatch(/^\.bar/);
    expect(on.updatedAt).not.toBe(STARTER_LIVE.updatedAt);
    const own = {
      files: { ...STARTER_LIVE.files, "section-blocky-bar.html": "<p>{{title}}</p>" },
      updatedAt: "t",
    };
    expect(themeWithBlocks(own, { blocky: "on" }).files["section-blocky-bar.html"]).toBe("<p>{{title}}</p>");
  });

  it("refuse at start a bad name, a core block's name, a broken template and physical CSS", () => {
    expect(() => createPluginRegistry([withBlock("blocka", { name: "Bad" })])).toThrow(/block name/);
    expect(() =>
      createPluginRegistry([withSetup("text", (ctx) => ctx.blocks.add({ ...bar, name: "image" }))]),
    ).toThrow(/core block/);
    expect(() => createPluginRegistry([withBlock("blockb", { template: "{{#open}}x" })])).toThrow(/blockb/);
    expect(() => createPluginRegistry([withBlock("blockc", { css: ".x { margin-left: 1rem; }" })])).toThrow(
      /left or right/,
    );
  });

  it("refuse at start a description that is empty, over 200 characters or more than one line", () => {
    const bad: [string, string][] = [
      ["blockd", " "],
      ["blocke", "a".repeat(201)],
      ["blockf", "One.\nTwo."],
    ];
    for (const [id, description] of bad)
      expect(() => createPluginRegistry([withBlock(id, { description })])).toThrow(/description/);
  });

  it("refuse at start a sample that is not an object even when their fields turn it into one", () => {
    const fields = { safeParse: (v: unknown) => titled.safeParse(typeof v === "string" ? { title: v } : v) };
    const sample = "Road closed today" as unknown as { title: string };
    expect(() => createPluginRegistry([withBlock("blockh", { fields, sample })])).toThrow(/sample/);
  });

  it("refuse at start a sample their own fields do not pass", () => {
    const sample = {} as { title: string };
    expect(() => createPluginRegistry([withBlock("blockg", { sample })])).toThrow(/sample/);
  });

  it("refuse at start a loader without a function or without its one line for the AI", () => {
    const run = async () => ({});
    const bad = { blocki: { adds: "", run }, blockj: { adds: "posts", run: "x" } } as const;
    for (const [id, load] of Object.entries(bad))
      expect(() => createPluginRegistry([withBlock(id, { load: load as never })])).toThrow(/load/);
  });
});
