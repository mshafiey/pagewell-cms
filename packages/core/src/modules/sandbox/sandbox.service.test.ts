import type { Role } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { businessProfile, categories, lists, media, posts, userRoles, users } from "../../db/schema/index.js";
import type { Assets } from "../../ports/assets.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { auditRows } from "../content.test-utils.js";
import { registerContentGuard } from "../content-guard.js";
import { listLiveCards } from "../live/live.cards.js";
import { findLivePost } from "../live/live.items.js";
import { findSiteMenus } from "../live/live.site.js";
import { readSiteVersion, registerSiteVersion } from "../live/site-version.js";
import { createPage } from "../pages/pages.service.js";
import { createPost } from "../posts/posts.service.js";
import { searchContent } from "../search/search.service.js";
import { DEFAULT_BRAND } from "../settings/settings.defaults.js";
import { getSettings, updateSettings } from "../settings/settings.service.js";
import { setupSite } from "../site-setup/site-setup.service.js";
import { createCategory } from "../taxonomy/taxonomy.service.js";
import { assertNoSandbox } from "./sandbox.guard.js";
import { getSandbox, sampleStarter, startSandbox, stopSandbox, switchSandbox } from "./sandbox.service.js";
import { sampleFiles } from "./sandbox.test-utils.js";

const OWNER = "01J00000000000000000000001";
const as = (role: Role): Actor => ({ type: "user", userId: OWNER, role });
const owner = as("owner");
const doc = { type: "doc" as const, content: [{ type: "paragraph" as const }] };
/** 7 company photos × (original, 480, 960). */
const COMPANY_FILES = 21;

async function siteWith(locales: ("en" | "fa")[]): Promise<TestDeps> {
  const t = await createTestDeps();
  const createdAt = t.clock.now();
  await t.deps.db.insert(users).values({ id: OWNER, username: "owner", displayName: "Owner", createdAt });
  await t.deps.db.insert(userRoles).values({ userId: OWNER, roleId: "owner" });
  if (locales.length > 1) await updateSettings(t.deps, owner, { locales });
  return t;
}
const newPost = (t: TestDeps) =>
  createPost(t.deps, owner, { translations: [{ locale: "en", title: "Mine", slug: "mine", body: doc }] });
beforeAll(() => registerContentGuard(assertNoSandbox));
afterAll(() => registerContentGuard(null));

const cards = (t: TestDeps, locale: "en" | "fa") => listLiveCards(t.deps, locale, { limit: 50 });

describe("sandbox", () => {
  let t: TestDeps;
  beforeAll(async () => {
    t = await siteWith(["en", "fa"]);
    registerSiteVersion(t.deps);
  });

  it("starts on an empty site and loads the company sample in every site language", async () => {
    expect(await getSandbox(t.deps, owner)).toMatchObject({ active: false, canStart: true });
    const before = await readSiteVersion(t.deps);
    expect(await startSandbox(t.deps, owner, "company", sampleFiles)).toMatchObject({ active: true });
    expect(await cards(t, "en")).toHaveLength(12);
    expect(await cards(t, "fa")).toHaveLength(12);
    const menus = await findSiteMenus(t.deps, "en");
    expect(menus.main).toHaveLength(5);
    expect(menus.footer.map((m) => [m.label, m.children.length])).toEqual([
      ["Product", 2],
      ["Company", 3],
    ]);
    expect((await getSettings(t.deps)).settings.brand?.look.base).toBe("studio");
    expect(await readSiteVersion(t.deps)).not.toBe(before);
    expect(await auditRows(t, "sandbox.start")).toHaveLength(1);
  });

  it("names the writers of sample posts: disabled users without a role", async () => {
    const writers = await t.deps.db.select().from(users);
    const samples = writers.filter((w) => w.email?.endsWith("@sample-author.invalid"));
    expect(samples.map((w) => [w.displayName, w.status])).toEqual([
      ["Mina Rahimi", "disabled"],
      ["Tom Weiss", "disabled"],
      ["Leila Karimi", "disabled"],
    ]);
    expect((await findLivePost(t.deps, "en", "write-a-brand-voice"))?.authorName).toBe("Mina Rahimi");
    expect(await t.deps.db.select().from(userRoles)).toEqual([{ userId: OWNER, roleId: "owner" }]);
  });

  it("writes the rows as lists, finds list words in search, and brings a Business and voice profile", async () => {
    expect((await t.deps.db.select().from(lists)).map((l) => l.data.type)).toEqual([
      "numbers",
      "steps",
      "questions",
      "numbers",
      "people",
      "timeline",
    ]);
    const hits = await searchContent(t.deps, { q: "Rahimi", locale: "en" });
    expect(hits.items.map((h) => h.type)).toContain("page");
    const [profile] = await t.deps.db.select().from(businessProfile);
    expect(profile?.live.texts.map((x) => x.locale)).toEqual(["en", "fa"]);
  });

  it("stores the photos with their sizes and gives the posts their covers", async () => {
    expect(t.storage.files.size).toBe(COMPANY_FILES);
    expect(await t.deps.db.select({ id: media.id }).from(media)).toHaveLength(7);
    for (const c of await cards(t, "fa")) expect(c.coverKey && t.storage.files.has(c.coverKey)).toBe(true);
  });

  it("refuses real content and a second start while it is on", async () => {
    await expect(newPost(t)).rejects.toMatchObject({ code: "conflict" });
    const page = { translations: [{ locale: "en" as const, title: "Mine", slug: "mine", blocks: [] }] };
    await expect(createPage(t.deps, owner, page)).rejects.toMatchObject({ code: "conflict" });
    const category = { translations: [{ locale: "en" as const, name: "Mine", slug: "mine" }] };
    await expect(createCategory(t.deps, owner, category)).rejects.toMatchObject({ code: "conflict" });
    await expect(startSandbox(t.deps, owner, "company", sampleFiles)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("is for the owner only, never for an admin or the AI", async () => {
    await expect(switchSandbox(t.deps, as("admin"), "company", sampleFiles)).rejects.toMatchObject({
      code: "forbidden",
    });
    const ai: Actor = { type: "ai", userId: OWNER, role: "owner", clientId: "c" };
    await expect(stopSandbox(t.deps, ai)).rejects.toMatchObject({ code: "forbidden" });
    await expect(getSandbox(t.deps, as("editor"))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses a template without a sample", async () => {
    await expect(switchSandbox(t.deps, owner, "shop" as never, sampleFiles)).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("switches by replacing the sample, its photos and its brand", async () => {
    const oldFiles = [...t.storage.files.keys()];
    await switchSandbox(t.deps, owner, "personal", sampleFiles);
    expect((await getSettings(t.deps)).settings.brand?.look.base).toBe("moss");
    expect(t.storage.files.size).toBe(12); // 4 personal photos × 3 widths
    for (const key of oldFiles) expect(t.storage.files.has(key)).toBe(false);
    expect(await t.deps.db.select({ id: media.id }).from(media)).toHaveLength(4);
    expect((await t.deps.db.select().from(users)).filter((u) => u.status === "disabled")).toEqual([]);
  });

  it("turns off by deleting all sample data; people and real uploads stay", async () => {
    const real = { id: "01KPWS00000000000000000098", key: "media/2026/11/01kpws00000000000000000098.png" };
    const createdAt = t.clock.now();
    await t.deps.db
      .insert(media)
      .values({ ...real, filename: "a.png", mimeType: "image/png", size: 1, uploadedBy: OWNER, createdAt });
    await t.deps.storage.put(real.key, new ArrayBuffer(1), { contentType: "image/png" });
    expect(await stopSandbox(t.deps, owner)).toMatchObject({ active: false, canStart: false });
    expect([...t.storage.files.keys()]).toEqual([real.key]);
    expect(await t.deps.db.select({ id: media.id }).from(media)).toEqual([{ id: real.id }]);
    expect(await cards(t, "en")).toEqual([]);
    expect(await t.deps.db.select().from(lists)).toEqual([]);
    expect((await getSettings(t.deps)).settings.brand).toEqual(DEFAULT_BRAND);
    expect((await searchContent(t.deps, { q: "walk", locale: "en" })).items).toEqual([]);
    const [profile] = await t.deps.db.select().from(businessProfile);
    expect(profile?.live.texts).toEqual([]);
    expect((await t.deps.db.select({ id: users.id }).from(users)).map((u) => u.id)).toEqual([OWNER]);
    await expect(stopSandbox(t.deps, owner)).rejects.toMatchObject({ code: "conflict" });
  });

  it("never starts on a site with content, even one draft", async () => {
    await t.deps.db.delete(media);
    expect((await newPost(t)).status).toBe("draft");
    expect(await getSandbox(t.deps, owner)).toMatchObject({ active: false, canStart: false });
    await expect(startSandbox(t.deps, owner, "company", sampleFiles)).rejects.toMatchObject({
      code: "conflict",
    });
  });
});

describe("sandbox loads", () => {
  it("only the site's languages", async () => {
    const t = await siteWith(["en"]);
    await startSandbox(t.deps, owner, "company", sampleFiles);
    expect(await cards(t, "en")).toHaveLength(12);
    expect(await cards(t, "fa")).toEqual([]);
  });

  it("starts without its photos when the site ships none: no cover, no media, every page there", async () => {
    const t = await siteWith(["en"]);
    // Some hosts answer a missing file with a page instead of a 404.
    const html: Assets = { read: async () => new TextEncoder().encode("<!doctype html>").buffer };
    await startSandbox(t.deps, owner, "company", html);
    expect(t.storage.files.size).toBe(0);
    expect(await t.deps.db.select({ id: media.id }).from(media)).toEqual([]);
    const covers = await t.deps.db.select({ cover: posts.coverMediaId }).from(posts);
    expect(covers.length).toBeGreaterThan(0);
    expect(covers.every((p) => p.cover === null)).toBe(true);
    await stopSandbox(t.deps, owner);
    expect((await getSandbox(t.deps, owner)).canStart).toBe(true);
  });

  it("takes its photos back out when the site changed meanwhile", async () => {
    const t = await siteWith(["en"]);
    let raced = false;
    const racing: Assets = {
      async read(path) {
        if (!raced) {
          raced = true; // a category is made while the photos load: the batch guard must refuse
          await t.deps.db.insert(categories).values({ id: "01KPWS00000000000000000099", parentId: null });
        }
        return sampleFiles.read(path);
      },
    };
    await expect(startSandbox(t.deps, owner, "company", racing)).rejects.toMatchObject({ code: "conflict" });
    expect(t.storage.files.size).toBe(0);
    expect(await t.deps.db.select({ id: media.id }).from(media)).toEqual([]);
  });

  it("puts nothing when storage fails halfway", async () => {
    const t = await siteWith(["en"]);
    let puts = 0;
    const real = t.deps.storage;
    const failing = {
      ...t.deps,
      storage: {
        ...real,
        put: (...a: Parameters<typeof real.put>) =>
          ++puts === 5 ? Promise.reject(new Error("storage down")) : real.put(...a),
      },
    };
    await expect(startSandbox(failing, owner, "company", sampleFiles)).rejects.toThrow("storage down");
    expect(t.storage.files.size).toBe(0);
  });

  it("fills a new site from the first setup, the blog type with the personal sample", async () => {
    const t = await createTestDeps();
    const createdAt = t.clock.now();
    await t.deps.db.insert(users).values({ id: OWNER, username: "owner", displayName: "Owner", createdAt });
    const input = { name: "My site", locales: ["en" as const], type: "blog" as const, samples: true };
    await setupSite(t.deps, owner, input, sampleStarter(sampleFiles));
    expect(await getSandbox(t.deps, owner)).toMatchObject({ active: true, preset: "personal" });
  });
});
