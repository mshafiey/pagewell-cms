import { updateSettings } from "@pagewell/core";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import type { ThemeView } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { person, testSite } from "../mcp.test-utils.js";

// The AI's design tools tell it about the page blocks and themes of the plugins that are on (ADR 0044).

const heading = {
  safeParse: (v: unknown) => {
    const text = (v as { heading?: unknown } | null)?.heading;
    return typeof text === "string"
      ? { success: true as const, data: { heading: text } }
      : { success: false as const, error: { issues: [{ path: ["heading"], message: "Required" }] } };
  },
};

createPluginRegistry([
  definePlugin({
    id: "shelf",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Shelf", what: "Shows items.", adds: "a shelf section.", icon: "grid" },
    permissions: [],
    setup(ctx) {
      ctx.blocks.add({
        name: "row",
        label: "Shelf row",
        description: "A row of the newest items with a heading.",
        fields: heading,
        sample: { heading: "New this week" },
        template: `<section class="shelf-row"><h2>{{heading}}</h2></section>`,
        load: { adds: "items: the newest items (title, url, photo)", run: async () => ({ items: [] }) },
      });
    },
  }),
]);

async function site(on: boolean) {
  const s = await testSite();
  if (on) await updateSettings(s.deps, person(), { plugins: { shelf: "on" } });
  return s;
}

describe("plugin blocks in the design tools", () => {
  it("follow the core blocks in the pages guide while their plugin is on", async () => {
    const guide: unknown = await (await site(true)).call("get_guide", { id: "pages" });
    if (typeof guide !== "string") throw new Error("the guide is text");
    expect(guide.indexOf("`shelf-row`")).toBeGreaterThan(guide.indexOf("hero"));
    expect(guide).toContain("A row of the newest items with a heading.");
    expect(guide).toContain('{"heading":"New this week"}');
    expect(guide).toContain("(do not set): items: the newest items (title, url, photo).");
  });

  it("are left out of the pages guide while their plugin is off", async () => {
    const guide: unknown = await (await site(false)).call("get_guide", { id: "pages" });
    expect(guide).not.toContain("shelf-row");
  });

  it("are listed by get_theme with their plugin", async () => {
    const view = (await (await site(true)).call("get_theme")) as unknown as ThemeView;
    expect(view.plugins?.blocks).toEqual([expect.objectContaining({ kind: "shelf-row", plugin: "shelf" })]);
  });
});
