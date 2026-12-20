import { STARTER_THEME } from "@pagewell/render";
import { BlockSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { createPage } from "../modules/pages/pages.service.js";
import { createSiteEnv, owner } from "../modules/site-draft/site-draft.test-utils.js";
import { getTheme } from "../modules/site-draft/theme.service.js";
import type { Parser } from "./contract.js";
import { pluginDesign } from "./design.js";
import { titled, turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

// A real Zod schema (core has no zod of its own): the hero block's data.
const hero = BlockSchema.options.find((o) => o.shape.type.value === "hero")?.shape.data;
if (!hero) throw new Error("hero block missing");
const heroData = hero as unknown as Parser<{ heading: string }>;

createPluginRegistry([
  withSetup("looky", (ctx) => {
    ctx.blocks.add({
      name: "banner",
      label: "Banner",
      description: "A wide heading across the page.",
      fields: heroData,
      sample: { heading: "Spring show" },
      template: `<header class="looky-banner">{{heading}}</header>`,
    });
    const theme = { name: "Calm", files: { ...STARTER_THEME } };
    ctx.themes.add({ name: "calm", theme, description: "Quiet colours, wide spacing." });
  }),
  withSetup("plain", (ctx) => {
    const block = { label: "Note", description: "One short note.", fields: titled };
    ctx.blocks.add({ ...block, name: "note", sample: { title: "Open late" }, template: "<p>{{title}}</p>" });
    const load = { adds: "posts: the newest posts (title, url)", run: async () => ({ posts: [] }) };
    ctx.blocks.add({ ...block, name: "feed", sample: { title: "News" }, template: "<p>{{title}}</p>", load });
  }),
]);

const BANNER = "looky-banner";
const NOTE_FILE = `section-${BANNER}.html`;

describe("the AI's design list of plugin blocks and themes", () => {
  it("is empty while no plugin is on", () => {
    expect(pluginDesign({})).toEqual({ blocks: [], themes: [] });
  });

  it("shows a block of a plugin that is on with its fields, sample and plugin", () => {
    const [banner] = pluginDesign({ looky: "on" }).blocks;
    expect(banner).toMatchObject({ kind: BANNER, label: "Banner", plugin: "looky" });
    expect(banner?.sample).toEqual({ heading: "Spring show" });
    expect(banner?.fields).toMatch(/^heading\*: text/);
  });

  it("names the sample's fields when the block's parser is not a Zod schema", () => {
    expect(pluginDesign({ plain: "on" }).blocks[0]?.fields).toBe("title");
  });

  it("says what a block's loader adds, and nothing for a block without one", () => {
    const [note, feed] = pluginDesign({ plain: "on" }).blocks;
    expect(note).not.toHaveProperty("adds");
    expect(feed?.adds).toBe("posts: the newest posts (title, url)");
  });

  it("shows a theme of a plugin that is on with its id, name and description", () => {
    expect(pluginDesign({ looky: "on" }).themes).toEqual([
      { id: "looky:calm", name: "Calm", description: "Quiet colours, wide spacing." },
    ]);
    expect(pluginDesign({ plain: "on" }).themes).toEqual([]);
  });
});

/** The site (one RTL and one LTR language) with the banner on a live page in both, and a theme draft. */
async function siteWithBanner(theme = { ...STARTER_THEME }) {
  const env = await createSiteEnv();
  await turnOn(env, "looky");
  const banner = (n: number) => [
    { id: `01JC00000000000000000000F${n}`, type: BANNER, data: { heading: "Hi" } },
  ];
  const translations = [
    { locale: "en" as const, title: "Show", slug: "show", blocks: banner(1) },
    { locale: "fa" as const, title: "نمایش", slug: "fa-show", blocks: banner(2) },
  ];
  await createPage(env.deps, owner, { translations }, { publish: true });
  await env.change([{ op: "set_theme", theme: { name: "Mine", files: theme } }]);
  return env;
}

describe("get_theme with plugin blocks", () => {
  it("notes a plugin block the theme does not draw, instead of saying it shows nothing", async () => {
    const env = await siteWithBanner();
    const notes = (await getTheme(env.deps, owner, false)).issues.filter((i) => i.file === NOTE_FILE);
    expect(notes).toEqual([
      expect.objectContaining({ level: "note", message: expect.stringMatching(/looky/) }),
    ]);
  });

  it("has no note when the theme draws the block itself", async () => {
    const env = await siteWithBanner({ ...STARTER_THEME, [NOTE_FILE]: "<h2>{{heading}}</h2>" });
    const issues = (await getTheme(env.deps, owner, false)).issues;
    expect(issues.filter((i) => i.file === NOTE_FILE)).toEqual([]);
  });

  it("lists the plugins' blocks and themes even before the site has a theme", async () => {
    const env = await createSiteEnv();
    await turnOn(env, "looky");
    const view = await getTheme(env.deps, owner, false);
    expect(view).toMatchObject({ state: "none", theme: null });
    expect(view.plugins?.blocks.map((b) => b.kind)).toEqual([BANNER]);
    expect(view.plugins?.themes.map((t) => t.id)).toEqual(["looky:calm"]);
  });

  it("leaves out the plugins part while no plugin is on", async () => {
    const env = await createSiteEnv();
    expect(await getTheme(env.deps, owner, false)).not.toHaveProperty("plugins");
  });
});
