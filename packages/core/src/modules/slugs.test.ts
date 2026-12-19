import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../db/db.js";
import { pages, pageTranslations, posts, postTranslations, users } from "../db/schema/index.js";
import { createTestDb } from "../testing/index.js";
import { assertSlugsFree } from "./slugs.js";

const AT = "2026-01-01T00:00:00.000Z";
const AUTHOR = "01J00000000000000000000001";
const PAGE = "01J00000000000000000000002";
const POST = "01J00000000000000000000003";
const doc = { type: "doc" as const, content: [] };

let db: Db;
let queries: string[];
beforeEach(async () => {
  queries = [];
  db = await createTestDb({ onQuery: (sql) => queries.push(sql) });
  await db.insert(users).values({
    id: AUTHOR,
    username: "author",
    email: "author@example.test",
    displayName: "Author",
    createdAt: AT,
  });
  await db.insert(pages).values({ id: PAGE, authorId: AUTHOR, updatedAt: AT, createdAt: AT });
  await db
    .insert(pageTranslations)
    .values({ pageId: PAGE, locale: "en", title: "About", slug: "about", blocks: [] });
  await db.insert(posts).values({ id: POST, authorId: AUTHOR, updatedAt: AT, createdAt: AT, trashedAt: AT });
  await db
    .insert(postTranslations)
    .values({ postId: POST, locale: "fa", title: "سلام", slug: "سلام", body: doc });
  queries.length = 0;
});

describe("assertSlugsFree", () => {
  it("accepts a slug nobody uses", async () => {
    await expect(assertSlugsFree(db, [{ locale: "en", slug: "contact" }])).resolves.toBeUndefined();
  });

  it("accepts the same slug in another locale", async () => {
    await expect(assertSlugsFree(db, [{ locale: "fa", slug: "about" }])).resolves.toBeUndefined();
  });

  it("refuses a slug a page uses and names that page", async () => {
    await expect(
      assertSlugsFree(db, [{ locale: "en", slug: "about" }], { type: "post", id: POST }),
    ).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining(`The page "About" (id ${PAGE})`),
    });
  });

  it("keeps the slug of a trashed post taken and says where it is (RTL slug)", async () => {
    await expect(assertSlugsFree(db, [{ locale: "fa", slug: "سلام" }])).rejects.toMatchObject({
      code: "conflict",
      message: expect.stringContaining("in the trash"),
    });
  });

  it("lets an item keep its own slug", async () => {
    await expect(
      assertSlugsFree(db, [{ locale: "en", slug: "about" }], { type: "page", id: PAGE }),
    ).resolves.toBeUndefined();
  });

  it("checks pages and posts with two queries, and none for an empty list", async () => {
    await assertSlugsFree(db, [{ locale: "en", slug: "contact" }]);
    expect(queries).toHaveLength(2);
    await assertSlugsFree(db, []);
    expect(queries).toHaveLength(2);
  });
});
