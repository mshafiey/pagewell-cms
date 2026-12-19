import type { RichTextDoc } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { lists, posts } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { createPost, transitionPost, trashPost, updatePost } from "../posts/posts.service.js";
import { registerSearchIndex } from "./search.index.js";
import { searchContent } from "./search.service.js";
import { buildMatchQuery, COPY_END, COPY_MARK, markToHtml } from "./search.text.js";

let t: TestDeps;
const owner = () => as("owner");

let n = 0;
const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const post = (title: string, body: string, locale: "en" | "fa" = "fa") =>
  createPost(t.deps, owner(), {
    translations: [{ locale, title, slug: `s-${++n}`, body: doc(body) }],
  });
const publish = (id: string) => transitionPost(t.deps, owner(), id, { to: "published" });
const slugOf = (p: { translations: { slug: string }[] }) => p.translations[0]?.slug;
const find = (q: string, locale?: "en" | "fa") => searchContent(t.deps, { q, locale });
const blockId = () => t.deps.ids.newId();

beforeAll(async () => {
  t = await contentTestDeps();
  registerSearchIndex(t.deps);
});

describe("search index sync", () => {
  it("reads a list as the page shows it: missing words come from the main language", async () => {
    const [listId, entry] = [t.deps.ids.newId(), t.deps.ids.newId()];
    const texts = [
      { locale: "fa" as const, name: "چای" },
      { locale: "en" as const, name: "Tea", text: "Jasmine" },
    ];
    await t.deps.db.insert(lists).values({
      id: listId,
      updatedAt: "x",
      data: {
        type: "prices",
        texts: [{ locale: "en", name: "Card" }],
        entries: [{ id: entry, texts }],
      },
    });
    const blocks = [{ id: blockId(), type: "list-prices", data: { listId } }];
    const page = await createPage(t.deps, owner(), {
      translations: [{ locale: "fa", title: "منو", slug: "list-words", blocks }],
    });
    await transitionPage(t.deps, owner(), page.id, { to: "published" });
    expect((await find("jasmine")).items).toHaveLength(1);
    expect((await find("چای")).items).toHaveLength(1);
  });

  it("indexes on publish, drops on unpublish, ignores drafts", async () => {
    const p = await post("Quantum garden", "about carrots", "en");
    expect((await find("carrots")).items).toHaveLength(0);
    await publish(p.id);
    const hit = (await find("carrots")).items[0];
    expect(hit).toMatchObject({ type: "post", locale: "en" });
    await transitionPost(t.deps, owner(), p.id, { to: "draft" });
    expect((await find("carrots")).items).toHaveLength(0);
  });

  it("follows edits of live content", async () => {
    const p = await post("Edit me", "alpha", "en");
    await publish(p.id);
    await updatePost(t.deps, owner(), p.id, {
      translations: [
        { locale: "en", title: "Edit me", slug: p.translations[0]?.slug as string, body: doc("omegaword") },
      ],
    });
    expect((await find("alpha")).items).toHaveLength(0);
    expect((await find("omegaword")).items).toHaveLength(1);
  });

  it("indexes published pages from their block text", async () => {
    const pg = await createPage(t.deps, owner(), {
      translations: [
        {
          locale: "en",
          title: "Services",
          slug: "services-x",
          blocks: [{ id: blockId(), type: "hero", data: { heading: "Plumbing experts" } }],
        },
      ],
    });
    await transitionPage(t.deps, owner(), pg.id, { to: "published" });
    expect((await find("plumbing")).items[0]).toMatchObject({ type: "page", slug: "services-x" });
  });

  it("a trashed post is not found", async () => {
    const p = await post("Gone soon", "uniqueterm", "en");
    await publish(p.id);
    await transitionPost(t.deps, owner(), p.id, { to: "draft" });
    await trashPost(t.deps, owner(), p.id);
    expect((await find("uniqueterm")).items).toHaveLength(0);
  });
});

describe("Farsi", () => {
  it("an Arabic-letter query finds Persian-letter text", async () => {
    const p = await post("کتاب خوب", "این یک کتاب است");
    await publish(p.id);
    // Arabic yeh/kaf: "كتاب" and "ايـن"
    expect((await find("كتاب")).items.map((i) => i.slug)).toContain(slugOf(p));
    expect((await find("اين")).items.map((i) => i.slug)).toContain(slugOf(p));
  });

  it("finds ZWNJ words with and without the ZWNJ", async () => {
    const p = await post("نیم‌فاصله", "او می‌خواهد بروند");
    await publish(p.id);
    const ids = async (q: string) => (await find(q)).items.map((i) => i.slug);
    expect(await ids("می‌خواهد")).toContain(slugOf(p));
    expect(await ids("میخواهد")).toContain(slugOf(p));
    expect(await ids("نیمفاصله")).toContain(slugOf(p));
    expect(await ids("خواهد")).toContain(slugOf(p));
  });

  it("the snippet and the title never show the joined copies of the index", async () => {
    const body = "ما آنچه برای خوانندگان مهم است را گزارش می‌کنیم. بنویسید چه کسانی اینجا می‌نویسند.";
    const p = await post("دربارهٔ روزنامه‌نگاران", body);
    await publish(p.id);
    for (const q of ["میکنیم", "می‌کنیم", "مینویسند", "روزنامهنگاران"]) {
      const hit = (await find(q)).items.find((i) => i.slug === slugOf(p));
      expect(hit, q).toBeDefined();
      for (const shown of [hit?.snippet ?? "", hit?.title ?? ""]) {
        const plain = shown.replace(/<\/?mark>/g, "");
        expect(plain, q).not.toMatch(/میکنیم|مینویسند|روزنامهنگاران/);
        expect(plain, q).not.toContain(COPY_MARK);
      }
      expect(hit?.snippet.replace(/<\/?mark>/g, ""), q).toContain("گزارش");
      expect(hit?.title.replace(/<\/?mark>/g, "")).toBe("دربارهٔ روزنامه‌نگاران");
    }
  });

  it("a match deep in the copies of a long text shows the word in the text, marked, never a copy", async () => {
    // 40 different ZWNJ words: the copies alone are longer than one snippet window (24 words).
    const words = Array.from(
      { length: 40 },
      (_, i) => `واژه${"ابپتثجچحخد"[i % 10]}${"رزژسشصضطظع"[Math.floor(i / 10)]}‌ها`,
    );
    const p = await post("متن بلند", `آغاز متن ${words.join(" ")}`);
    await publish(p.id);
    const joined = (words[35] ?? "").replace("‌", "");
    const hit = (await find(joined)).items.find((i) => i.slug === slugOf(p));
    expect(hit).toBeDefined();
    const plain = (hit?.snippet ?? "").replace(/<\/?mark>/g, "");
    expect(hit?.snippet).toContain(`<mark>${words[35]}</mark>`);
    expect(hit?.snippet.startsWith("…")).toBe(true);
    expect(plain).not.toContain(joined);
    expect(plain).not.toContain(COPY_MARK);
    expect(plain).not.toContain(COPY_END);
  });

  it("a search without the ZWNJ marks the word as it is written", async () => {
    const p = await post("درباره ما", "بنویسید چه کسانی اینجا می‌نویسند و چگونه کار می‌کنید. ما گزارش می‌کنیم.");
    await publish(p.id);
    const snippet = async (q: string) => (await find(q)).items.find((i) => i.slug === slugOf(p))?.snippet;
    expect(await snippet("میکنیم")).toContain("<mark>می‌کنیم</mark>");
    expect(await snippet("مینویسند")).toContain("<mark>می‌نویسند</mark>");
    // Two words, one of them only in a copy: both are marked.
    const both = await snippet("گزارش میکنیم");
    expect(both).toContain("<mark>گزارش</mark>");
    expect(both).toContain("<mark>می‌کنیم</mark>");
  });

  it("a search word with a ZWNJ is one mark, and no part of it marks another word", async () => {
    const p = await post(
      "درباره کار ما",
      "روشن گزارش می‌کنیم. بنویسید چه کسانی اینجا می‌نویسند و چگونه کار می‌کنید.",
    );
    await publish(p.id);
    const snippet = async (q: string) =>
      (await find(q)).items.find((i) => i.slug === slugOf(p))?.snippet ?? "";
    const marks = (s: string) => s.match(/<mark>[^<]*<\/mark>/g);
    expect(marks(await snippet("می‌کنیم"))).toEqual(["<mark>می‌کنیم</mark>"]);
    expect(marks(await snippet("می‌کنیم مینویسند"))).toEqual(["<mark>می‌کنیم</mark>", "<mark>می‌نویسند</mark>"]);
    expect(marks(await snippet("می‌نویسند کار"))).toEqual(["<mark>می‌نویسند</mark>", "<mark>کار</mark>"]);
    // The last word is a prefix, like in the query.
    expect(marks(await snippet("می‌کنی"))).toEqual(["<mark>می‌کنیم</mark>", "<mark>می‌کنید</mark>"]);
  });

  it("the second look is small: an English search and a word deep in a long text keep their snippet", async () => {
    const far = await post("متن دور", `${"واژه ".repeat(2000)}می‌شناسیم`);
    await publish(far.id);
    const hit = (await find("میشناسیم")).items.find((i) => i.slug === slugOf(far));
    expect(hit).toBeDefined();
    expect(hit?.snippet).not.toContain("<mark>");
    expect(hit?.snippet.length).toBeLessThan(400);
    const en = await post("Far apart", `first ${"filler ".repeat(200)}second`, "en");
    await publish(en.id);
    const both = (await find("first second", "en")).items.find((i) => i.slug === slugOf(en));
    expect(both?.snippet).toContain("<mark>");
  });

  it("a mark holds whole letters, and text pieces are joined by one space", async () => {
    const body: RichTextDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "یک نوشتهٔ آزمایشی با متن " },
            { type: "text", text: "پررنگ", marks: [{ type: "bold" }] },
            { type: "text", text: " است." },
          ],
        },
      ],
    };
    const p = await createPost(t.deps, owner(), {
      translations: [{ locale: "fa", title: "نشانه", slug: `s-${++n}`, body }],
    });
    await publish(p.id);
    const hit = (await find("نوشته")).items.find((i) => i.slug === slugOf(p));
    expect(hit?.snippet).toContain("<mark>نوشتهٔ</mark> آزمایشی");
    expect(hit?.snippet).not.toMatch(/\s{2}/);
    expect(hit?.snippet).toContain("متن پررنگ است");
  });

  it("Arabic-Indic digits match Persian digits", async () => {
    const p = await post("سال ۱۴۰۴", "گزارش");
    await publish(p.id);
    expect((await find("١٤٠٤")).items.map((i) => i.slug)).toContain(slugOf(p));
  });
});

describe("query", () => {
  it("ranks a title match first and highlights safely", async () => {
    const a = await post("Zebra stripes", "nothing relevant", "en");
    const b = await post("Other", "all about zebra things <script>x</script>", "en");
    await publish(a.id);
    await publish(b.id);
    const { items } = await find("zebra", "en");
    expect(items.map((i) => i.slug)).toEqual([slugOf(a), slugOf(b)]);
    expect(items[0]?.title).toBe("<mark>Zebra</mark> stripes");
    expect(items[1]?.snippet).toContain("<mark>zebra</mark>");
    expect(items[1]?.snippet).not.toContain("<script>");
  });

  it("never returns withdrawn content, even when the index is stale", async () => {
    const p = await post("Stale one", "stalebody", "en");
    await publish(p.id);
    // Status changed without the hook (as if the index update had failed): index rows are now stale.
    await t.deps.db.update(posts).set({ status: "draft" }).where(eq(posts.id, p.id));
    expect((await find("stalebody")).items).toHaveLength(0);
  });

  it("pages through results", async () => {
    for (let i = 0; i < 3; i++) await publish((await post(`Pagetest ${i}`, "x", "en")).id);
    const first = await searchContent(t.deps, { q: "pagetest", limit: 2 });
    const second = await searchContent(t.deps, { q: "pagetest", limit: 2, offset: 2 });
    expect([first.items.length, first.hasMore, second.items.length, second.hasMore]).toEqual([
      2,
      true,
      1,
      false,
    ]);
  });

  it("treats operators and quotes as plain text and handles empty input", async () => {
    expect((await find('"')).items).toEqual([]);
    expect((await find("   ")).items).toEqual([]);
    await expect(find('zebra OR "a* NEAR(b) -c')).resolves.toBeDefined();
    expect(buildMatchQuery('a" OR b', "en")).toBe('"a" "OR" "b"');
    expect(buildMatchQuery("ab", "en")).toBe('"ab"*');
  });

  it("escapes HTML in marks", () => {
    expect(markToHtml("a<b>&\u0001c\u0002")).toBe("a&#60;b&#62;&#38;<mark>c</mark>");
  });
});
