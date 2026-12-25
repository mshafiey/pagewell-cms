import { changeSite, getSitePart, setHomePage, themePreviewToken } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { addPage, addPost, type TestSite, testSite } from "../public/public.test-utils.js";
import { connectAiApp } from "../server.test-utils.js";

const files = {
  "layout.html": "<main>{{>body}}</main>",
  "page.html": "<h1>Draft look: {{page.title}}</h1>",
  "post.html": "<h1>Draft look: {{post.title}}</h1>{{post.bodyHtml}}",
  "category.html": "<h1>{{category.name}}</h1>",
  "search.html": "{{>pw.search}}",
  "not-found.html": "<p>Not here</p>",
  "theme.css": "body{margin:0}",
};

/** A theme draft in the site preview (not live). */
async function draftTheme({ deps, owner }: TestSite, more: Record<string, string> = {}) {
  const rev = (await getSitePart(deps, owner, "theme").catch(() => null))?.rev ?? "";
  await changeSite(deps, owner, {
    changes: [{ op: "set_theme", theme: { name: "Draft", files: { ...files, ...more } } }],
    seen: { theme: rev },
  });
}

describe("theme preview link", () => {
  it("draws a page with the theme draft, sandboxed, while the live site keeps its look", async () => {
    const site = await testSite(["en"]);
    await addPage(site, "en", "about");
    await draftTheme(site);
    const { token } = await themePreviewToken(
      site.deps,
      site.owner,
      site.platform.config.authSecret,
      "/en/about/",
    );
    const res = await site.call("GET", `/preview/theme/${token}`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Draft look: Page about");
    expect(res.headers.get("content-security-policy")).toMatch(/sandbox allow-same-origin$/);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await (await site.call("GET", "/en/about/")).text()).not.toContain("Draft look");
  });

  it("draws another address with ?path= and refuses a wrong link", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello", { title: "Hello" });
    await draftTheme(site);
    const { token } = await themePreviewToken(site.deps, site.owner, site.platform.config.authSecret, "/en/");
    const post = await site.call("GET", `/preview/theme/${token}?path=/en/hello/`);
    expect(await post.text()).toContain("Draft look: Hello");
    const wrong = await site.call("GET", `/preview/theme/${token}x`);
    expect(wrong.status).toBe(404);
    expect(wrong.headers.get("content-type")).toContain("text/html");
  });

  it("draws the home page the same at the language root and at its own slug", async () => {
    const site = await testSite(["en"]);
    const home = await addPage(site, "en", "welcome");
    await setHomePage(site.deps, site.owner, home.id);
    await draftTheme(site, { "home.html": "<h1>Front: {{page.url}}</h1>" });
    const { token } = await themePreviewToken(site.deps, site.owner, site.platform.config.authSecret, "/en/");
    for (const path of ["/en/", "/en/welcome/"]) {
      const res = await site.call("GET", `/preview/theme/${token}?path=${path}`);
      expect(await res.text()).toContain("<h1>Front: /en/</h1>");
    }
  });
});

describe("site preview in the admin", () => {
  it("draws the page with the site's theme, every part marked, and no script", async () => {
    const site = await testSite(["en"]);
    const res = await site.call("GET", "/api/admin/site-draft/preview?locale=en", { cookie: site.cookie });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { html: string; page: string; sections: unknown[] };
    expect(body.page).toBe("front");
    expect(body.html).toContain(`<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`);
    expect((await site.call("GET", "/api/admin/site-draft/preview?locale=en")).status).toBe(401);
  });
});

describe("get_site_data through MCP", () => {
  it("reads the published site as data, the map and one route", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello", { title: "Hello", text: "Body words" });
    await addPost(site, "en", "draft", { title: "Unpublished", draft: true });
    const token = await connectAiApp(site.call, site.cookie);
    const ask = async (args: Record<string, unknown>) => {
      const res = await site.call("POST", "/mcp", {
        origin: null,
        headers: { authorization: `Bearer ${token}` },
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "get_site_data", arguments: args },
        },
      });
      return JSON.stringify(await res.json());
    };
    const map = await ask({});
    expect(map).toContain("/en/hello/");
    expect(map).not.toContain("Unpublished");
    expect(await ask({ route: "/en/hello/" })).toContain("Body words");
  });
});
