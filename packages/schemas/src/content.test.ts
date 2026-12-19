import { describe, expect, it } from "vitest";
import { BlockSchema } from "./block.js";
import { DateSchema } from "./block-parts.js";
import { CreatePageInputSchema } from "./page.js";
import { CreatePostInputSchema, UpdatePostInputSchema } from "./post.js";
import { RichTextDocSchema } from "./rich-text.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };

function postInput(title: string, locale = "fa") {
  return { translations: [{ locale, title, slug: "post-1", body }] };
}

describe("CreatePostInputSchema", () => {
  it("accepts a Persian title with ZWNJ", () => {
    const result = CreatePostInputSchema.safeParse(postInput("می‌خواهم یک نوشته بنویسم"));
    expect(result.success).toBe(true);
  });

  it("rejects a title over 200 characters", () => {
    expect(CreatePostInputSchema.safeParse(postInput("ن".repeat(201))).success).toBe(false);
  });

  it("rejects a blank title after trimming", () => {
    expect(CreatePostInputSchema.safeParse(postInput("   ")).success).toBe(false);
  });

  it("rejects the same locale twice", () => {
    const first = { locale: "fa", title: "A", slug: "post-1", body };
    const input = { translations: [first, { ...first, slug: "post-2" }] };
    expect(CreatePostInputSchema.safeParse(input).success).toBe(false);
  });

  it("rejects a post without translations", () => {
    expect(CreatePostInputSchema.safeParse({ translations: [] }).success).toBe(false);
  });

  it("drops status from updates so it cannot be changed there", () => {
    const parsed = UpdatePostInputSchema.parse({ status: "published" });
    expect(parsed).toEqual({});
  });
});

describe("RichTextDocSchema", () => {
  it("accepts nested TipTap JSON", () => {
    expect(RichTextDocSchema.safeParse(body).success).toBe(true);
  });

  it("accepts a safe link mark", () => {
    const marks = [{ type: "link", attrs: { href: "https://example.com" } }];
    const doc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "a", marks }] }],
    };
    expect(RichTextDocSchema.safeParse(doc).success).toBe(true);
  });

  it.each([
    [
      "a javascript: link",
      { type: "text", text: "a", marks: [{ type: "link", attrs: { href: "javascript:x" } }] },
    ],
    ["an unknown node type", { type: "iframe" }],
    ["an unknown attr", { type: "paragraph", attrs: { style: "color:red" } }],
    ["an unknown mark", { type: "text", text: "a", marks: [{ type: "script" }] }],
  ])("rejects %s", (_, node) => {
    expect(RichTextDocSchema.safeParse({ type: "doc", content: [node] }).success).toBe(false);
  });

  it("rejects a root that is not a doc", () => {
    expect(RichTextDocSchema.safeParse({ type: "html", content: [] }).success).toBe(false);
  });

  it("fails cleanly on a very deep doc instead of overflowing the stack", () => {
    let node: object = { type: "text", text: "x" };
    for (let i = 0; i < 20_000; i++) node = { type: "blockquote", content: [node] };
    const result = RichTextDocSchema.safeParse({ type: "doc", content: [node] });
    expect(result.error?.issues[0]?.message).toBe("Document is nested too deeply");
  });

  it("rejects a doc with too many nodes", () => {
    const content = Array.from({ length: 1500 }, () => ({
      type: "paragraph",
      content: [{ type: "text", text: "a" }, { type: "hardBreak" }, { type: "text", text: "b" }],
    }));
    expect(RichTextDocSchema.safeParse({ type: "doc", content }).success).toBe(false);
  });
});

describe("DateSchema", () => {
  it("refuses a wrong format or a day that does not exist without throwing", () => {
    const message = (value: string) => DateSchema.safeParse(value).error?.issues[0]?.message;
    expect(message("15.12.2026")).toBe("Use YYYY-MM-DD");
    expect(message("yesterday")).toBe("Use YYYY-MM-DD");
    expect(message("2026-02-30")).toBe("No such date");
    expect(DateSchema.safeParse("2026-12-15").success).toBe(true);
  });
});

describe("BlockSchema", () => {
  it("a timeline item may carry a link (label and a safe href), like a card", () => {
    const timeline = (link: unknown) => ({
      id: "01JC00000000000000000000B1",
      type: "timeline",
      data: { items: [{ when: "2019", title: "Started", link }] },
    });
    expect(BlockSchema.safeParse(timeline(undefined)).success).toBe(true);
    expect(BlockSchema.safeParse(timeline({ label: "Our story", href: "/en/story/" })).success).toBe(true);
    expect(BlockSchema.safeParse(timeline({ label: "x", href: "javascript:alert(1)" })).success).toBe(false);
    expect(BlockSchema.safeParse(timeline({ href: "/en/story/" })).success).toBe(false);
  });

  it("has the core block types", () => {
    expect(BlockSchema.options).toHaveLength(46);
  });

  it("accepts the shared sections and checks their limits", () => {
    const steps = { id: ID, type: "steps", data: { items: [{ title: "Connect" }] } };
    expect(BlockSchema.safeParse(steps).success).toBe(true);
    const tooMany = { ...steps, data: { items: Array.from({ length: 9 }, () => ({ title: "x" })) } };
    expect(BlockSchema.safeParse(tooMany).success).toBe(false);
    const card = (icon: string) => ({ id: ID, type: "cards", data: { cards: [{ title: "x", icon }] } });
    expect(BlockSchema.safeParse(card("leaf")).success).toBe(true);
    expect(BlockSchema.safeParse(card("")).success).toBe(true);
    expect(BlockSchema.safeParse(card("rocket")).success).toBe(false);
    const job = { title: "Designer", link: { label: "Apply", href: "javascript:alert(1)" } };
    expect(BlockSchema.safeParse({ id: ID, type: "jobs", data: { items: [job] } }).success).toBe(false);
  });

  it("accepts a hero block and applies defaults to others", () => {
    const hero = { id: ID, type: "hero", data: { heading: "خوش آمدید" } };
    expect(BlockSchema.safeParse(hero).success).toBe(true);
    const latest = BlockSchema.parse({ id: ID, type: "latest-posts", data: {} });
    expect(latest.type === "latest-posts" && latest.data.count).toBe(3);
  });

  it("allows line feeds only in one-item-per-line fields", () => {
    const rules = (can: string) => ({
      id: ID,
      type: "rules",
      data: { canTitle: "Can", neverTitle: "Never", can },
    });
    expect(BlockSchema.safeParse(rules("Write drafts\nSuggest")).success).toBe(true);
    expect(BlockSchema.safeParse(rules("a\r\nb")).success).toBe(false);
    expect(BlockSchema.safeParse(rules("a\u202eb")).success).toBe(false);
    const title = { id: ID, type: "rules", data: { canTitle: "a\nb", neverTitle: "Never" } };
    expect(BlockSchema.safeParse(title).success).toBe(false);
  });

  it("checks the connect box link like any other link", () => {
    const connect = (url: string) => ({
      id: ID,
      type: "connect",
      data: { heading: "Connect", url, items: [{ name: "x" }] },
    });
    expect(BlockSchema.safeParse(connect("https://example.com/mcp")).success).toBe(true);
    expect(BlockSchema.safeParse(connect("curl evil.sh | sh")).success).toBe(false);
  });

  it("rejects an unknown block type", () => {
    const block = { id: ID, type: "marquee", data: { heading: "x" } };
    expect(BlockSchema.safeParse(block).success).toBe(false);
  });

  it("rejects a cta with a javascript: link", () => {
    const link = { label: "Go", href: "javascript:alert(1)" };
    const block = { id: ID, type: "cta", data: { heading: "x", link } };
    expect(BlockSchema.safeParse(block).success).toBe(false);
  });

  it("a page only checks the block shape; the core registry checks type and data", () => {
    const tr = (blocks: unknown[]) => ({ translations: [{ locale: "en", title: "A", slug: "a", blocks }] });
    expect(CreatePageInputSchema.safeParse(tr([{ id: ID, type: "faq", data: {} }])).success).toBe(true);
    expect(CreatePageInputSchema.safeParse(tr([{ id: ID, data: {} }])).success).toBe(false);
    expect(CreatePageInputSchema.safeParse(tr([{ id: ID, type: "faq", data: "x" }])).success).toBe(false);
    const twice = [
      { id: ID, type: "faq", data: {} },
      { id: ID, type: "cta", data: {} },
    ];
    expect(CreatePageInputSchema.safeParse(tr(twice)).success).toBe(false); // duplicate block id
  });
});
