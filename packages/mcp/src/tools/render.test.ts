import { describe, expect, it } from "vitest";
import { ADMIN_ORIGIN, fakeRender, testSite } from "../mcp.test-utils.js";

const files = {
  "layout.html": "<main>{{>body}}</main>",
  "page.html": "<h1>{{page.title}}</h1>",
  "post.html": "<h1>{{post.title}}</h1>{{post.bodyHtml}}",
  "category.html": "<h1>{{category.name}}</h1>",
  "search.html": "{{>pw.search}}",
  "not-found.html": "<p>Not here</p>",
  "theme.css": "body{margin:0}",
};

/** A site with the fake renderer and a theme draft. */
async function themedSite() {
  const site = await testSite("owner", { render: fakeRender() });
  await site.call("change_website", { changes: [{ op: "set_theme", theme: { name: "Calm", files } }] });
  return site;
}

describe("preview_theme", () => {
  it("gives the model a private link, and the view the drawn page with a strict CSP", async () => {
    const site = await themedSite();
    const reply = await site.rpc("tools/call", { name: "preview_theme", arguments: { path: "/en/" } });
    const result = reply.result as {
      content: { text: string }[];
      _meta: { view: { html: string; previewUrl: string } };
    };
    const forModel = JSON.parse(result.content[0]?.text ?? "{}");
    expect(forModel.previewUrl.startsWith(`${ADMIN_ORIGIN}/preview/theme/`)).toBe(true);
    expect(forModel).not.toHaveProperty("html");
    expect(result._meta.view.previewUrl).toBe(forModel.previewUrl);
    expect(result._meta.view.html).toContain("content-security-policy");
    expect(result._meta.view.html).toContain("/en/");
  });

  it("still gives the link when the page cannot be drawn", async () => {
    const render = { ...fakeRender(), drawThemePage: async () => Promise.reject(new Error("cannot draw")) };
    const site = await testSite("owner", { render });
    await site.call("change_website", { changes: [{ op: "set_theme", theme: { name: "Calm", files } }] });
    const reply = await site.rpc("tools/call", { name: "preview_theme", arguments: {} });
    const result = reply.result as { isError: boolean; _meta: { view: object } };
    expect(result.isError).toBe(false);
    expect(result._meta.view).not.toHaveProperty("html");
  });

  it("says plainly when there is no theme yet", async () => {
    const site = await testSite("owner", { render: fakeRender() });
    expect(await site.refused("preview_theme", {})).toContain("no theme");
  });
});

describe("get_site_data", () => {
  it("reads the map and one route through the renderer", async () => {
    const site = await testSite("owner", { render: fakeRender() });
    expect(await site.call("get_site_data", {})).toEqual({ routes: [{ path: "/en/", type: "home" }] });
    expect(await site.call("get_site_data", { language: "fa", route: "/fa/" })).toEqual({
      route: "/fa/",
      type: "home",
    });
    expect(await site.refused("get_site_data", { route: "/en/missing/" })).toContain("No such address");
  });

  it("answers the JSON Schema of the site data to editors", async () => {
    const site = await testSite("owner", { render: fakeRender() });
    expect(await site.call("get_site_data", { schema: true })).toMatchObject({ type: "object" });
    const author = await testSite("author", { render: fakeRender() });
    expect(await author.refused("get_site_data", { schema: true })).toBeTruthy();
  });
});
