import { describe, expect, it } from "vitest";
import { PageBlockChangeSchema, PageListQuerySchema } from "./page.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";

describe("PageBlockChangeSchema", () => {
  it("adds a block after another one or first", () => {
    const block = { id: ID, type: "hero", data: { heading: "Hi" } };
    const add = (after: unknown) => ({ op: "add_block", locale: "en", block, after });
    expect(PageBlockChangeSchema.safeParse(add(ID)).success).toBe(true);
    expect(PageBlockChangeSchema.safeParse(add(null)).success).toBe(true);
    expect(PageBlockChangeSchema.safeParse(add("not-an-id")).success).toBe(false);
  });

  it("hides a block without sending its data", () => {
    const hide = { op: "update_block", locale: "fa", id: ID, hidden: true };
    expect(PageBlockChangeSchema.safeParse(hide).success).toBe(true);
  });

  it("refuses an unknown change", () => {
    expect(PageBlockChangeSchema.safeParse({ op: "publish", locale: "en", id: ID }).success).toBe(false);
  });
});

describe("PageListQuerySchema", () => {
  it("has no category or author filter", () => {
    const query = PageListQuerySchema.parse({ categoryId: ID, authorId: ID });
    expect(query).not.toHaveProperty("categoryId");
    expect(query).not.toHaveProperty("authorId");
  });
});
