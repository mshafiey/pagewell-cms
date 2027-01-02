import { transitionPost } from "@pagewell/core";
import { beforeEach, describe, expect, it } from "vitest";
import { addPost, type TestSite, testSite } from "./public.test-utils.js";

// A host may refuse every read for hours, e.g. after a daily limit (ADR 0111).

let site: TestSite;
beforeEach(async () => {
  site = await testSite(["fa", "en"]);
});

const open = async (path: string) => {
  const res = await site.call("GET", path);
  await site.platform.background.settle();
  return res;
};

/** From now on the database answers no read. `after`: it still answers that many. */
function refuseReads(after = 0) {
  const { platform } = site;
  let left = after;
  const db = new Proxy(platform.db, {
    get(target, name) {
      if (name === "select" && left-- > 0) return target.select.bind(target);
      if (name === "select") throw new Error("D1_ERROR: daily limit");
      const value = Reflect.get(target, name) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  Object.assign(platform, { db });
}

describe("while the database refuses reads", () => {
  it.each(["fa", "en"] as const)("shows the last known copy of a page in %s", async (locale) => {
    await addPost(site, locale, "story", { title: "First words" });
    const page = await (await open(`/${locale}/story/`)).text();
    // A change elsewhere makes the stored page old.
    await addPost(site, locale, "other");
    refuseReads();
    const res = await open(`/${locale}/story/`);
    expect(res.status).toBe(200);
    expect(res.headers.get("x-cache")).toBe("stale");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-security-policy")).toBeTruthy();
    expect(await res.text()).toBe(page);
  });

  it("does so too when the reads stop in the middle of a page", async () => {
    await addPost(site, "en", "story");
    await open("/en/story/");
    await addPost(site, "en", "other");
    refuseReads(1);
    const res = await open("/en/story/");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-cache")).toBe("stale");
    expect(res.headers.get("content-type")).toContain("text/html");
  });

  it("leads from / to the main language", async () => {
    await open("/");
    refuseReads();
    const res = await open("/");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/fa/");
  });

  it("shows no copy that is more than a day old, also from a store that forgets nothing", async () => {
    await open("/");
    await open("/en/");
    site.platform.clock.advance(23 * 60 * 60 * 1000);
    refuseReads();
    expect((await open("/en/")).headers.get("x-cache")).toBe("stale");
    expect((await open("/")).status).toBe(302);
    site.platform.clock.advance(2 * 60 * 60 * 1000);
    expect((await open("/en/")).status).toBe(500);
    expect((await open("/")).status).toBe(500);
  });

  it("answers 500 for an address it never drew", async () => {
    refuseReads();
    expect((await open("/en/never/")).status).toBe(500);
  });

  it("does not bring back a post whose address was opened after it was taken down", async () => {
    const post = await addPost(site, "en", "story");
    await open("/en/story/");
    await transitionPost(site.deps, site.owner, post.id, { to: "draft" });
    expect((await open("/en/story/")).status).toBe(404);
    refuseReads();
    expect((await open("/en/story/")).status).toBe(404);
  });
});

describe("the numbers of the posts list", () => {
  const counts = async () =>
    (await (await site.call("GET", "/api/admin/posts/counts", { cookie: site.cookie })).json()) as {
      draft: number;
      published: number;
    };

  it("follow a publish and a take-down at once, while the published part is kept", async () => {
    await addPost(site, "en", "one");
    expect(await counts()).toMatchObject({ published: 1, draft: 0 });
    await site.platform.background.settle();
    const post = await addPost(site, "en", "two");
    await addPost(site, "en", "three", { draft: true });
    expect(await counts()).toMatchObject({ published: 2, draft: 1 });
    await site.platform.background.settle();
    await transitionPost(site.deps, site.owner, post.id, { to: "draft" });
    expect(await counts()).toMatchObject({ published: 1, draft: 2 });
  });
});
