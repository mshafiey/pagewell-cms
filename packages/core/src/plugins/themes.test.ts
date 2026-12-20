import { STARTER_THEME } from "@pagewell/render";
import { describe, expect, it } from "vitest";
import { ai, createSiteEnv } from "../modules/site-draft/site-draft.test-utils.js";
import { findLiveTheme } from "../modules/site-draft/theme.repo.js";
import { themeNow } from "../modules/site-draft/theme.service.js";
import { author, turnOn, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

const calm = { name: "Calm", files: { ...STARTER_THEME } };
const withTheme = (id: string, theme: unknown, name = "calm", description?: string) =>
  withSetup(id, (ctx) => ctx.themes.add({ name, theme: theme as typeof calm, description }));

const [themy] = createPluginRegistry([withTheme("themy", calm)]);
const pick = themy?.adminRoutes.find((r) => r.path === "/themes/calm");
const choose = (deps: Parameters<NonNullable<typeof pick>["run"]>[0]["deps"], actor: typeof ai) =>
  pick?.run({ body: undefined, params: {}, deps, actor });

describe("plugin themes", () => {
  it("are installed with their id and a route that picks them", () => {
    expect(themy?.themes.map((t) => t.id)).toEqual(["themy:calm"]);
    expect(pick).toMatchObject({ method: "POST", permission: "pages:edit" });
  });

  it("go to the site preview as one step; the live site keeps its theme until Apply", async () => {
    const env = await createSiteEnv();
    await turnOn(env, "themy");
    expect(await choose(env.deps, ai)).toMatchObject({ step: expect.any(String) });
    expect(await themeNow(env.deps)).toMatchObject({ state: "draft", theme: { name: "Calm" } });
    expect(await findLiveTheme(env.deps.db)).toBeNull();
  });

  it("need a person or AI who may edit the preview, and the plugin on", async () => {
    const env = await createSiteEnv();
    await expect(choose(env.deps, ai)).rejects.toMatchObject({ code: "not_found" });
    await turnOn(env, "themy");
    await expect(choose(env.deps, author)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuse at start a theme that is not whole, does not parse or names a physical side", () => {
    const { "layout.html": _, ...noLayout } = STARTER_THEME;
    expect(() => createPluginRegistry([withTheme("thema", { name: "X", files: noLayout })])).toThrow(
      /layout/,
    );
    const broken = { name: "X", files: { ...STARTER_THEME, "page.html": "{{#open}}" } };
    expect(() => createPluginRegistry([withTheme("themb", broken)])).toThrow(/page.html/);
    const physical = { name: "X", files: { ...STARTER_THEME, "theme.css": ".a { margin-right: 1px; }" } };
    expect(() => createPluginRegistry([withTheme("themc", physical)])).toThrow(/left or right/);
    expect(() => createPluginRegistry([withTheme("themd", calm, "Calm")])).toThrow(/theme name/);
  });

  it("refuse at start a description of more than one line", () => {
    expect(() => createPluginRegistry([withTheme("theme", calm, "calm", "One.\nTwo.")])).toThrow(
      /description/,
    );
  });
});
