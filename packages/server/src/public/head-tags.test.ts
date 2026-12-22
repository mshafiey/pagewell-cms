import { updateSettings } from "@pagewell/core";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { addPost, testSite } from "./public.test-utils.js";

const counter = definePlugin({
  id: "counter",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Counter", what: "Counts visits.", adds: "a counter script.", icon: "grid" },
  permissions: [],
  setup(ctx) {
    ctx.head.add({
      scriptHosts: ["cdn.counter.example"],
      connectHosts: ["count.counter.example"],
      scripts: { ask: "ask();" },
      tags: () => [
        { kind: "script", src: "https://cdn.counter.example/c.js", defer: true, data: { "data-site": "s1" } },
      ],
    });
  },
});
const plugins = createPluginRegistry([counter]);

describe("plugin head tags on live pages", () => {
  it("the CSP allows the installed plugins' hosts; the tag is on pages only while the plugin is on", async () => {
    const site = await testSite(["en"], { plugins });
    await addPost(site, "en", "hello");
    const off = await site.call("GET", "/en/hello/");
    const csp = off.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("script-src 'self' https://cdn.counter.example");
    expect(csp).toContain("connect-src 'self' https://cdn.counter.example https://count.counter.example");
    expect(await off.text()).not.toContain("cdn.counter.example/c.js");
    await updateSettings(site.deps, site.owner, { plugins: { counter: "on" } });
    const on = await (await site.call("GET", "/en/hello/")).text();
    expect(on).toContain('<script src="https://cdn.counter.example/c.js" defer data-site="s1"></script>');
  });

  it("the site serves a plugin's own script as JavaScript, with no query, and nothing else there", async () => {
    const site = await testSite(["en"], { plugins });
    site.platform.queries.length = 0;
    const res = await site.call("GET", "/api/public/plugins/counter/scripts/ask.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await res.text()).toBe("ask();");
    expect((await site.call("GET", "/api/public/plugins/counter/scripts/other.js")).status).toBe(404);
    expect((await site.call("GET", "/api/public/plugins/nobody/scripts/ask.js")).status).toBe(404);
    expect(site.platform.queries).toEqual([]);
  });
});
