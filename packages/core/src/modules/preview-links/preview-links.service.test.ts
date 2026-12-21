import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { posts, previewLinks } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { sha256Hex } from "../auth/crypto.js";
import { aiAs, as, auditRows, contentTestDeps, OTHER } from "../content.test-utils.js";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { createPost, transitionPost, trashPost } from "../posts/posts.service.js";
import { findPreviewPage, findPreviewPost } from "./preview-links.read.js";
import {
  createPreviewLink,
  listPreviewLinks,
  openPreviewLink,
  revokePreviewLink,
} from "./preview-links.service.js";

let t: TestDeps;
const DAY = 24 * 60 * 60 * 1000;
const owner = as("owner");
const doc = {
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "Body" }] }],
};

const draftPost = (actor = owner) =>
  createPost(t.deps, actor, { translations: [{ locale: "en", title: "Draft", slug: "draft", body: doc }] });
const tokenOf = (path: string) => path.split("/").pop() as string;
const share = async (id: string, extra = {}) =>
  createPreviewLink(t.deps, owner, { kind: "post", id, locale: "en", ...extra });

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("createPreviewLink", () => {
  it("gives a long random secret once and stores only its SHA-256", async () => {
    const post = await draftPost();
    const { link, path } = await share(post.id);
    const token = tokenOf(path);
    expect(path).toBe(`/preview/draft/${token}`);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [row] = await t.deps.db.select().from(previewLinks);
    expect(row?.tokenHash).toBe(await sha256Hex(token));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(link).not.toHaveProperty("tokenHash");
  });

  it("lasts 7 days unless the person chooses, and never more than 30", async () => {
    const post = await draftPost();
    const plain = await share(post.id);
    expect(Date.parse(plain.link.expiresAt) - Date.parse(plain.link.createdAt)).toBe(7 * DAY);
    const short = await share(post.id, { days: 1 });
    expect(Date.parse(short.link.expiresAt) - Date.parse(short.link.createdAt)).toBe(DAY);
    await expect(share(post.id, { days: 31 })).rejects.toThrow();
  });

  it("audits who shared which draft, without the secret", async () => {
    const post = await draftPost();
    const { path } = await share(post.id);
    const [row] = await auditRows(t, "preview_link.create");
    expect(row).toMatchObject({ actorId: owner.userId, targetType: "post", targetId: post.id });
    expect(JSON.stringify(row)).not.toContain(tokenOf(path));
  });

  it("refuses the AI, even with edit rights", async () => {
    const post = await draftPost();
    await expect(
      createPreviewLink(t.deps, aiAs("owner"), { kind: "post", id: post.id, locale: "en" }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("needs the right to edit this draft", async () => {
    const post = await draftPost();
    const author = as("author", OTHER);
    await expect(
      createPreviewLink(t.deps, author, { kind: "post", id: post.id, locale: "en" }),
    ).rejects.toMatchObject({ code: "forbidden" });
    const mine = await createPost(t.deps, author, {
      translations: [{ locale: "en", title: "Mine", slug: "mine", body: doc }],
    });
    await expect(
      createPreviewLink(t.deps, author, { kind: "post", id: mine.id, locale: "en" }),
    ).resolves.toBeTruthy();
  });

  it("shares drafts only, in a language the draft has", async () => {
    const post = await draftPost();
    await expect(share(post.id, { locale: "fa" })).rejects.toMatchObject({ code: "validation" });
    await transitionPost(t.deps, owner, post.id, { to: "published" });
    await expect(share(post.id)).rejects.toMatchObject({ code: "conflict" });
  });
  it("refuses a share that a publish overtook between the read and the write", async () => {
    const post = await draftPost();
    // The publish lands after the service read the draft, right before its batch runs.
    const db = t.deps.db;
    const racing = new Proxy(db, {
      get(target, key, receiver) {
        if (key !== "batch") return Reflect.get(target, key, receiver);
        return async (statements: Parameters<typeof db.batch>[0]) => {
          await target
            .update(posts)
            .set({ status: "published", publishedAt: t.clock.now(), updatedAt: "2026-01-02T00:00:00.000Z" })
            .where(eq(posts.id, post.id));
          return target.batch(statements);
        };
      },
    });
    const deps = { ...t.deps, db: racing };
    await expect(
      createPreviewLink(deps, owner, { kind: "post", id: post.id, locale: "en" }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await t.deps.db.select().from(previewLinks)).toHaveLength(0);
    expect(await auditRows(t, "preview_link.create")).toHaveLength(0);
    // Back to draft: still no link from the overtaken share.
    await transitionPost(t.deps, owner, post.id, { to: "draft" });
    expect(await t.deps.db.select().from(previewLinks)).toHaveLength(0);
  });
});

describe("openPreviewLink", () => {
  it("finds the draft by its secret and nothing for a wrong or malformed one", async () => {
    const post = await draftPost();
    const token = tokenOf((await share(post.id)).path);
    expect(await openPreviewLink(t.deps, token)).toMatchObject({
      kind: "post",
      targetId: post.id,
      locale: "en",
      answer: false,
    });
    const wrong = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
    expect(await openPreviewLink(t.deps, wrong)).toBeNull();
    t.queries.length = 0;
    expect(await openPreviewLink(t.deps, "short")).toBeNull();
    expect(await openPreviewLink(t.deps, `${"a".repeat(42)}'`)).toBeNull();
    expect(t.queries).toHaveLength(0);
  });

  it("finds nothing once the link ran out", async () => {
    const post = await draftPost();
    const token = tokenOf((await share(post.id, { days: 1 })).path);
    t.clock.advance(DAY);
    expect(await openPreviewLink(t.deps, token)).toBeNull();
  });

  it("finds nothing once the link was revoked, and audits the revoke", async () => {
    const post = await draftPost();
    const { link, path } = await share(post.id);
    await revokePreviewLink(t.deps, owner, link.id);
    expect(await openPreviewLink(t.deps, tokenOf(path))).toBeNull();
    expect(await auditRows(t, "preview_link.revoke")).toHaveLength(1);
  });

  it("ends every link when the draft is scheduled or goes live", async () => {
    const post = await draftPost();
    const token = tokenOf((await share(post.id)).path);
    await transitionPost(t.deps, owner, post.id, { to: "published" });
    await transitionPost(t.deps, owner, post.id, { to: "draft" });
    expect(await openPreviewLink(t.deps, token)).toBeNull();
    const later = tokenOf((await share(post.id)).path);
    t.clock.advance(1000);
    const publishAt = new Date(Date.parse(t.clock.now()) + DAY).toISOString();
    await transitionPost(t.deps, owner, post.id, { to: "scheduled", publishAt });
    expect(await openPreviewLink(t.deps, later)).toBeNull();
  });
});

describe("listPreviewLinks / revokePreviewLink", () => {
  it("lists the working links of one draft for people only", async () => {
    const post = await draftPost();
    await share(post.id, { days: 1 });
    const kept = await share(post.id, { days: 3 });
    t.clock.advance(2 * DAY);
    const list = await listPreviewLinks(t.deps, owner, { kind: "post", id: post.id });
    expect(list.map((l) => l.id)).toEqual([kept.link.id]);
    await expect(
      listPreviewLinks(t.deps, aiAs("owner"), { kind: "post", id: post.id }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("refuses a revoke from the AI or from someone who cannot edit the draft", async () => {
    const post = await draftPost();
    const { link } = await share(post.id);
    await expect(revokePreviewLink(t.deps, aiAs("owner"), link.id)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(revokePreviewLink(t.deps, as("author", OTHER), link.id)).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("draft reads for the preview", () => {
  it("reads the current draft post and page, never a trashed or live one", async () => {
    const post = await draftPost();
    expect((await findPreviewPost(t.deps, post.id, "en"))?.post.title).toBe("Draft");
    await trashPost(t.deps, owner, post.id);
    expect(await findPreviewPost(t.deps, post.id, "en")).toBeUndefined();
    const page = await createPage(t.deps, owner, {
      translations: [{ locale: "en", title: "About", slug: "about", blocks: [] }],
    });
    expect((await findPreviewPage(t.deps, page.id, "en"))?.title).toBe("About");
    await transitionPage(t.deps, owner, page.id, { to: "published" });
    expect(await findPreviewPage(t.deps, page.id, "en")).toBeUndefined();
  });
});
