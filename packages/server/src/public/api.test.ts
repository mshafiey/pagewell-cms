import { describe, expect, it } from "vitest";
import { addPost, testSite } from "./public.test-utils.js";

const contact = {
  name: "A visitor",
  email: "visitor@example.test",
  message: "Hello",
  locale: "en",
  captchaToken: "pass",
};

describe("public site: JSON API", () => {
  it("takes a contact message from this site with a solved captcha", async () => {
    const site = await testSite(["en"]);
    const res = await site.call("POST", "/api/public/contact", { body: contact, clientIp: "198.51.100.7" });
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(site.platform.captcha.calls.at(-1)).toMatchObject({
      hostname: "admin.example.test",
      ip: "198.51.100.7",
    });
    const inbox = await site.call("GET", "/api/admin/messages", { cookie: site.cookie });
    expect(JSON.stringify(await inbox.json())).toContain("visitor@example.test");
  });

  it("refuses a form from another site, a failed captcha and a body that is too large", async () => {
    const site = await testSite(["en"]);
    const foreign = await site.call("POST", "/api/public/contact", {
      body: contact,
      origin: "https://evil.example",
    });
    expect(foreign.status).toBe(403);
    const robot = await site.call("POST", "/api/public/contact", {
      body: { ...contact, captchaToken: "fail" },
    });
    expect(robot.status).toBe(400);
    const big = await site.call("POST", "/api/public/newsletter", {
      body: { email: "a@example.test", locale: "en", captchaToken: "x".repeat(5000) },
    });
    expect(big.status).toBe(413);
  });

  it("takes a newsletter sign-up and allows only GET, HEAD and the two forms", async () => {
    const site = await testSite(["en"]);
    const res = await site.call("POST", "/api/public/newsletter", {
      body: { email: "reader@example.test", locale: "en", captchaToken: "pass" },
    });
    expect(res.status).toBe(201);
    const wrong = await site.call("DELETE", "/api/public/posts");
    expect(wrong.status).toBe(405);
    expect(wrong.headers.get("allow")).toBe("GET, HEAD");
    expect((await site.call("POST", "/api/public/search")).status).toBe(405);
  });

  it("lists published posts and searches them without internal ids; reads may be kept a while", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "kettle", { title: "Kettle care" });
    await addPost(site, "en", "draft-kettle", { title: "Kettle draft", draft: true });
    const posts = await site.call("GET", "/api/public/posts?locale=en");
    expect(posts.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=300");
    const list = (await posts.json()) as { items: { slug: string }[] };
    expect(list.items.map((p) => p.slug)).toEqual(["kettle"]);
    const found = (await (await site.call("GET", "/api/public/search?q=kettle")).json()) as {
      items: Record<string, unknown>[];
    };
    expect(found.items).toHaveLength(1);
    expect(found.items[0]).not.toHaveProperty("id");
  });

  it("answers JSON with the API headers, a 404 for an unknown redirect and a rate limit", async () => {
    const site = await testSite(["en"], { limits: { public: { limit: 1, periodSeconds: 60 } } });
    const res = await site.call("GET", "/api/public/redirect?path=/nowhere/");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const limited = await site.call("GET", "/api/public/posts?locale=en");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    expect((await site.call("GET", "/api/other")).status).toBe(404);
  });
});
