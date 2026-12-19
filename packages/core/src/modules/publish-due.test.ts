import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../testing/index.js";
import { as, auditRows, contentTestDeps } from "./content.test-utils.js";
import { readSiteVersion } from "./live/site-version.js";
import { createPage, getPage, transitionPage } from "./pages/pages.service.js";
import { createPost, getPost, transitionPost } from "./posts/posts.service.js";
import { DUE_PER_RUN, publishDueContent } from "./publish-due.js";
import { searchContent } from "./search/search.service.js";

let t: TestDeps;
const editor = () => as("editor");
const HOUR = 3_600_000;
let T0: string;
const inHours = (h: number) => new Date(Date.parse(T0) + h * HOUR).toISOString();
let n = 0;

async function scheduledPost(publishAt: string, title = "Plain") {
  const body = {
    type: "doc" as const,
    content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: title }] }],
  };
  const post = await createPost(t.deps, editor(), {
    translations: [{ locale: "en", title, slug: `s-${++n}`, body }],
  });
  await transitionPost(t.deps, editor(), post.id, { to: "scheduled", publishAt });
  return post.id;
}

const bySystem = async (action: string) =>
  (await auditRows(t, action)).filter((r) => r.actorType === "system");

beforeEach(async () => {
  t = await contentTestDeps();
  T0 = t.clock.now();
});

describe("publishDueContent", () => {
  it("leaves items that are not due yet, with two queries and no version bump", async () => {
    const id = await scheduledPost(inHours(1));
    const version = await readSiteVersion(t.deps);
    t.queries.length = 0;
    expect(await publishDueContent(t.deps)).toBe(0);
    expect(t.queries).toHaveLength(2);
    expect((await getPost(t.deps, editor(), id)).status).toBe("scheduled");
    expect(await readSiteVersion(t.deps)).toBe(version);
  });

  it("publishes a due post: live at its own time, audited as system, searchable, one version bump", async () => {
    const at = inHours(2);
    const id = await scheduledPost(at, "Zebracornfield");
    const events: { id: string; by: string }[] = [];
    t.deps.hooks.on("content:afterPublish", (e) => void events.push(e));
    const version = await readSiteVersion(t.deps);
    t.clock.set(inHours(2.05));
    expect(await publishDueContent(t.deps)).toBe(1);
    expect(await getPost(t.deps, editor(), id)).toMatchObject({
      status: "published",
      publishAt: null,
      publishedAt: at,
    });
    expect((await bySystem("post.transition"))[0]).toMatchObject({
      targetId: id,
      actorId: null,
      meta: { from: "scheduled", to: "published" },
    });
    expect(events).toEqual([{ type: "post", id, by: "system" }]);
    expect(await readSiteVersion(t.deps)).toBe(version + 1);
    expect((await searchContent(t.deps, { q: "Zebracornfield", locale: "en" })).items).toHaveLength(1);
  });

  it("publishes a due page too", async () => {
    const blocks = [{ id: t.deps.ids.newId(), type: "hero", data: { heading: "Opening day" } }];
    const page = await createPage(t.deps, editor(), {
      translations: [{ locale: "en", title: "Soon", slug: "soon", blocks }],
    });
    await transitionPage(t.deps, editor(), page.id, { to: "scheduled", publishAt: inHours(1) });
    t.clock.set(inHours(1));
    expect(await publishDueContent(t.deps)).toBe(1);
    expect((await getPage(t.deps, editor(), page.id)).status).toBe("published");
    expect(await bySystem("page.transition")).toHaveLength(1);
    expect((await searchContent(t.deps, { q: "opening", locale: "en" })).items).toHaveLength(1);
  });

  it("publishes at most the run size, the rest on the next run, with a bounded query count", async () => {
    for (let i = 0; i < DUE_PER_RUN + 3; i++) await scheduledPost(inHours(3));
    t.clock.set(inHours(3.1));
    const version = await readSiteVersion(t.deps);
    t.queries.length = 0;
    expect(await publishDueContent(t.deps)).toBe(DUE_PER_RUN);
    expect(t.queries.length).toBeLessThan(50);
    expect(await publishDueContent(t.deps)).toBe(3);
    expect(await publishDueContent(t.deps)).toBe(0);
    expect(await readSiteVersion(t.deps)).toBe(version + 2);
  });

  it("skips items already published or moved back to draft", async () => {
    const live = await scheduledPost(inHours(4));
    const back = await scheduledPost(inHours(4));
    await transitionPost(t.deps, editor(), live, { to: "published" });
    await transitionPost(t.deps, editor(), back, { to: "draft" });
    t.clock.set(inHours(5));
    expect(await publishDueContent(t.deps)).toBe(0);
    expect((await getPost(t.deps, editor(), live)).publishedAt).toBe(T0);
    expect((await getPost(t.deps, editor(), back)).status).toBe("draft");
    expect(await bySystem("post.transition")).toHaveLength(0);
  });

  it("changes nothing when the batch fails, so the next run publishes it", async () => {
    const id = await scheduledPost(inHours(6));
    t.clock.set(inHours(6.1));
    const failing = {
      ...t.deps,
      db: Object.create(t.deps.db, { batch: { value: () => Promise.reject(new Error("database down")) } }),
    };
    await expect(publishDueContent(failing)).rejects.toThrow("database down");
    expect((await getPost(t.deps, editor(), id)).status).toBe("scheduled");
    expect(await publishDueContent(t.deps)).toBe(1);
    expect((await getPost(t.deps, editor(), id)).status).toBe("published");
  });
});
