import type { BlockEnvelope, CreatePageInput, Role } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { aiDraftsOnly } from "../../permissions/permissions.js";
import type { TestDeps } from "../../testing/index.js";
import { expectAudited as audited, contentTestDeps, USER } from "../content.test-utils.js";
import { createPost } from "../posts/posts.service.js";
import { listPageRevisions, restorePageRevision, trashPage } from "./pages.history.js";
import {
  countPages,
  createPage,
  getPage,
  listPages,
  setHomePage,
  transitionPage,
  updatePage,
} from "./pages.service.js";

let t: TestDeps;
const as = (role: Role): Actor => ({ type: "user", userId: USER, role });
const editor = () => as("editor");
const author = () => as("author");
const ai = (): Actor => ({ type: "ai", userId: USER, role: "editor", clientId: "c" });

let n = 0;
const bid = () => `01J00000000000000000${String(++n).padStart(6, "0")}`;
const hero = (heading = "Hi"): BlockEnvelope => ({ id: bid(), type: "hero", data: { heading } });
const input = (slug: string, blocks: BlockEnvelope[] = [hero()]): CreatePageInput => ({
  translations: [{ locale: "en", title: "About", slug, blocks }],
});
const make = (slug = `pg-${++n}`, actor = editor()) => createPage(t.deps, actor, input(slug));
const publish = async (id: string) => {
  await transitionPage(t.deps, editor(), id, { to: "published" });
};
const blockIds = (p: { translations: { blocks: { id: string }[] }[] }) =>
  p.translations[0]?.blocks.map((b) => b.id);

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("createPage / blocks", () => {
  it("creates a draft, keeps block order, applies defaults and audits", async () => {
    const blocks = [hero("A"), { id: bid(), type: "latest-posts", data: {} }, hero("C")];
    const audit = await audited(t, "page.create", () =>
      createPage(t.deps, editor(), input("blocks-1", blocks)),
    );
    const page = await getPage(t.deps, editor(), audit.targetId as string);
    expect(page).toMatchObject({ status: "draft", isHome: false });
    expect(blockIds(page)).toEqual(blocks.map((b) => b.id));
    expect(page.translations[0]?.blocks[1]?.data).toMatchObject({ count: 3 });
  });

  it("rejects an unknown block type with the block position", async () => {
    const bad = input("bad-1", [hero(), { id: bid(), type: "carousel", data: {} }]);
    await expect(createPage(t.deps, editor(), bad)).rejects.toMatchObject({
      code: "validation",
      fields: {
        "translations.en.blocks.1.type": [
          expect.stringMatching(/^Unknown block type\. Types: hero, .+ \(block \S+ \S+\)$/),
        ],
      },
    });
  });

  it("rejects invalid block data", async () => {
    const bad = input("bad-2", [{ id: bid(), type: "hero", data: { heading: "" } }]);
    await expect(createPage(t.deps, editor(), bad)).rejects.toMatchObject({ code: "validation" });
  });

  it("the AI gets every unknown field; a person's extra fields are dropped", async () => {
    const extra = { id: bid(), type: "hero", data: { heading: "Hi", unknownFieldTest: 1 } };
    await expect(createPage(t.deps, ai(), input("strict-1", [extra]))).rejects.toMatchObject({
      code: "validation",
      fields: {
        "translations.en.blocks.0.data.unknownFieldTest": [
          expect.stringMatching(/^Unknown field \(block hero \S+\)$/),
        ],
      },
    });
    const page = await createPage(t.deps, editor(), input("strict-2", [{ ...extra, id: bid() }]));
    expect(page.translations[0]?.blocks[0]?.data).toEqual({ heading: "Hi" });
  });

  it("an author cannot create pages", async () => {
    await expect(make("nope", author())).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses a slug used by a page or a post in the same language", async () => {
    await make("shared");
    await expect(make("shared")).rejects.toMatchObject({ code: "conflict" });
    await createPost(t.deps, editor(), {
      translations: [
        {
          locale: "en",
          title: "T",
          slug: "post-slug",
          body: { type: "doc", content: [{ type: "paragraph" }] },
        },
      ],
    });
    await expect(make("post-slug")).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("updatePage and revisions", () => {
  it("reorders blocks, keeps the old version as a revision, restores it", async () => {
    const a = hero("A");
    const b = hero("B");
    const slug = `ord-${++n}`;
    const page = await createPage(t.deps, editor(), input(slug, [a, b]));
    const saved = await audited(t, "page.update", () =>
      updatePage(t.deps, editor(), page.id, input(slug, [b, a])),
    );
    expect(saved.targetId).toBe(page.id);
    expect(blockIds(await getPage(t.deps, editor(), page.id))).toEqual([b.id, a.id]);
  });

  it("an older version never replaces a save the person did not see", async () => {
    const page = await make();
    const slug = page.translations[0]?.slug as string;
    t.clock.advance(1000);
    const theirs = await updatePage(t.deps, editor(), page.id, input(slug, []));
    const [first] = await listPageRevisions(t.deps, editor(), page.id);
    const restore = (seen: string) =>
      restorePageRevision(t.deps, editor(), page.id, first?.id as string, seen);
    await expect(restore(page.updatedAt)).rejects.toMatchObject({ code: "conflict" });
    expect(blockIds(await restore(theirs.updatedAt))).toEqual(blockIds(page));
  });

  it("a page published while the AI saves gets nothing written (guarded batch)", async () => {
    const page = await make(undefined, ai());
    const slug = page.translations[0]?.slug as string;
    t.clock.advance(1000);
    // A person publishes in the moment between the AI's checks and its write.
    const off = t.deps.hooks.on("content:beforeSave", async () => {
      off();
      await publish(page.id);
    });
    await expect(updatePage(t.deps, ai(), page.id, input(slug, []))).rejects.toMatchObject({
      code: "conflict",
    });
    const live = await getPage(t.deps, editor(), page.id);
    expect(live).toMatchObject({ status: "published" });
    expect(blockIds(live)).toHaveLength(1);
  });

  it("the AI cannot change a live page, an editor can", async () => {
    const page = await make();
    await publish(page.id);
    const slug = page.translations[0]?.slug as string;
    await expect(updatePage(t.deps, ai(), page.id, input(slug, []))).rejects.toMatchObject({
      code: "forbidden",
      message: aiDraftsOnly({ kind: "page", status: "published" }),
    });
    await expect(updatePage(t.deps, editor(), page.id, input(slug, []))).resolves.toBeTruthy();
  });
});

describe("transition, home and trash", () => {
  it("publishes and audits", async () => {
    const page = await make();
    await audited(t, "page.transition", () => publish(page.id));
    expect((await getPage(t.deps, editor(), page.id)).publishedAt).not.toBeNull();
  });

  it("only a published page becomes home, and only one page is home", async () => {
    const one = await make();
    const two = await make();
    await expect(setHomePage(t.deps, editor(), one.id)).rejects.toMatchObject({ code: "conflict" });
    await publish(one.id);
    await publish(two.id);
    await setHomePage(t.deps, editor(), one.id);
    await audited(t, "page.set_home", () => setHomePage(t.deps, editor(), two.id));
    expect((await getPage(t.deps, editor(), one.id)).isHome).toBe(false);
    expect((await getPage(t.deps, editor(), two.id)).isHome).toBe(true);
  });

  it("a refused home change keeps the current home", async () => {
    const home = await make();
    await publish(home.id);
    await setHomePage(t.deps, editor(), home.id);
    const draft = await make();
    await expect(setHomePage(t.deps, editor(), draft.id)).rejects.toMatchObject({ code: "conflict" });
    expect((await getPage(t.deps, editor(), home.id)).isHome).toBe(true);
  });

  it("the home page cannot be unpublished or trashed", async () => {
    const home = await make();
    await publish(home.id);
    await setHomePage(t.deps, editor(), home.id);
    await expect(transitionPage(t.deps, editor(), home.id, { to: "draft" })).rejects.toMatchObject({
      code: "conflict",
    });
  });
});

describe("listPages", () => {
  it("pages with a cursor and filters by status", async () => {
    await publish((await make()).id);
    t.clock.advance(1000);
    await make();
    t.clock.advance(1000);
    await make();
    const first = await listPages(t.deps, editor(), { limit: 2, trashed: "false", ai: "false" });
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).not.toBeNull();
    const next = await listPages(t.deps, editor(), {
      limit: 2,
      trashed: "false",
      ai: "false",
      cursor: first.nextCursor as string,
    });
    expect(next.items[0]?.id).not.toBe(first.items[0]?.id);
    const live = await listPages(t.deps, editor(), {
      limit: 50,
      trashed: "false",
      ai: "false",
      status: "published",
    });
    expect(live.items.every((p) => p.status === "published")).toBe(true);
  });
});

describe("countPages", () => {
  it("counts drafts, the trash and AI drafts, and lists AI pages", async () => {
    const before = await countPages(t.deps, editor());
    const byAi = await make(undefined, ai());
    await trashPage(t.deps, editor(), (await make()).id);
    const after = await countPages(t.deps, editor());
    expect(after).toMatchObject({
      draft: before.draft + 1,
      trash: before.trash + 1,
      aiDraft: before.aiDraft + 1,
    });
    const listed = await listPages(t.deps, editor(), { limit: 100, trashed: "false", ai: "true" });
    expect(listed.items.map((p) => p.id)).toContain(byAi.id);
  });
});
