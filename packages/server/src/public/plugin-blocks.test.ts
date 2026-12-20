import { createPage } from "@pagewell/core";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { testSite } from "./public.test-utils.js";

// A hand-written schema (the server package has no zod): keeps only `text`.
const fields = {
  safeParse: (v: unknown) => {
    const text = (v as { text?: unknown } | null)?.text;
    return typeof text === "string"
      ? { success: true as const, data: { text } }
      : { success: false as const, error: { issues: [{ path: ["text"], message: "Required" }] } };
  },
};

const bars = definePlugin({
  id: "bars",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Bars", what: "A bar on the page.", adds: "a bar section.", icon: "grid" },
  permissions: [],
  setup(ctx) {
    ctx.blocks.add({
      name: "notice",
      label: "Notice bar",
      description: "A bar with one short notice for visitors.",
      fields,
      sample: { text: "Closed on Monday" },
      template: `<aside class="bars-notice">{{text}}</aside>`,
      css: ".bars-notice { padding-inline: 1rem; }",
    });
  },
});
const plugins = createPluginRegistry([bars]);

async function siteWithBar() {
  const s = await testSite(["en"], { plugins });
  const blocks = [{ id: s.deps.ids.newId(), type: "bars-notice", data: { text: "Road closed <today>" } }];
  await createPage(
    s.deps,
    s.owner,
    { translations: [{ locale: "en", title: "News", slug: "news", blocks }] },
    { publish: true },
  );
  return s;
}

describe("public site: plugin blocks", () => {
  it("draws a plugin's section with its template and CSS while the plugin is on, text escaped", async () => {
    const s = await siteWithBar();
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { bars: "on" } } });
    const html = await (await s.call("GET", "/en/news/")).text();
    expect(html).toContain('<aside class="bars-notice">Road closed &lt;today&gt;</aside>');
    expect(html).toContain(".bars-notice { padding-inline: 1rem; }");
  });

  it("draws nothing for the section while the plugin is off", async () => {
    const s = await siteWithBar();
    const res = await s.call("GET", "/en/news/");
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("bars-notice");
  });
});
