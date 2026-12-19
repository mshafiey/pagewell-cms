import { describe, expect, it } from "vitest";
import { toJsonSchema } from "./json-schema.js";
import { McpProposeChangeInputSchema, PAGE_CHANGE_MOVED } from "./mcp.js";

// A change to a live post; a page is changed with change_website.
const ID = "01JC00000000000000000000A1";
describe("propose_change input", () => {
  it("is described as one flat object with every field", () => {
    const json = toJsonSchema(McpProposeChangeInputSchema) as {
      type: string;
      properties: object;
      required: string[];
    };
    expect(json.type).toBe("object");
    expect(Object.keys(json.properties)).toEqual(
      expect.arrayContaining(["type", "id", "note", "translations"]),
    );
    expect(json.required).toEqual(expect.arrayContaining(["type", "id", "note"]));
  });

  it("checks a post like update_draft_post, with field paths", () => {
    const post = McpProposeChangeInputSchema.safeParse({
      type: "post",
      id: ID,
      note: "x",
      translations: [{ locale: "en", slug: "Bad Slug" }],
    });
    expect(post.error?.issues.map((i) => i.path.join("."))).toContain("translations.0.slug");
  });

  it("sends a page to change_website", () => {
    const page = McpProposeChangeInputSchema.safeParse({ type: "page", id: ID, note: "x" });
    expect(page.error?.issues.map((i) => i.message)).toEqual([PAGE_CHANGE_MOVED]);
  });
});
