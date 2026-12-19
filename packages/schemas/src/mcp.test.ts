import { describe, expect, it } from "vitest";
import {
  McpCreatePostInputSchema,
  McpSubmitForReviewInputSchema,
  McpUpdateDraftPageInputSchema,
  McpUploadFromUrlInputSchema,
} from "./mcp.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const body = { type: "doc", content: [] };

describe("MCP post input", () => {
  const post = (fields: object) => ({ translations: [{ locale: "en", title: "A", slug: "a", ...fields }] });

  it("takes a rich text body or Markdown, exactly one", () => {
    expect(McpCreatePostInputSchema.safeParse(post({ body })).success).toBe(true);
    expect(McpCreatePostInputSchema.safeParse(post({ bodyMarkdown: "# Hi" })).success).toBe(true);
    expect(McpCreatePostInputSchema.safeParse(post({})).success).toBe(false);
    expect(McpCreatePostInputSchema.safeParse(post({ body, bodyMarkdown: "x" })).success).toBe(false);
  });
});

describe("update_draft_page input", () => {
  const message = (input: object) =>
    McpUpdateDraftPageInputSchema.safeParse({ id: ID, ...input }).error?.issues[0]?.message;

  it("says what to send when neither or both are sent", () => {
    expect(message({})).toMatch(/^Send translations/);
    const translations = [{ locale: "en", title: "A", slug: "a", blocks: [] }];
    const changes = [{ op: "remove_block", locale: "en", id: ID }];
    expect(message({ translations, changes })).toMatch(/not both/);
    expect(message({ changes })).toBeUndefined();
  });
});

describe("submit_for_review input", () => {
  const note = "Please publish this";

  it("takes one item or a list, not both", () => {
    const item = { type: "post", id: ID };
    expect(McpSubmitForReviewInputSchema.safeParse({ ...item, note }).success).toBe(true);
    expect(McpSubmitForReviewInputSchema.safeParse({ items: [item], note }).success).toBe(true);
    expect(McpSubmitForReviewInputSchema.safeParse({ ...item, items: [item], note }).success).toBe(false);
    expect(McpSubmitForReviewInputSchema.safeParse({ items: [item, item], note }).success).toBe(false);
  });

  it("asks for the home page with one page only", () => {
    expect(
      McpSubmitForReviewInputSchema.safeParse({ type: "page", id: ID, note, makeHome: true }).success,
    ).toBe(true);
    expect(
      McpSubmitForReviewInputSchema.safeParse({ type: "post", id: ID, note, makeHome: true }).success,
    ).toBe(false);
  });
});

describe("upload_media_from_url input", () => {
  it("takes an https address only", () => {
    expect(McpUploadFromUrlInputSchema.safeParse({ url: "https://example.com/a.jpg" }).success).toBe(true);
    for (const url of ["http://example.com/a.jpg", "file:///etc/passwd", "javascript:alert(1)"])
      expect(McpUploadFromUrlInputSchema.safeParse({ url }).success, url).toBe(false);
  });
});
