import { describe, expect, it } from "vitest";
import { mayChange } from "./post-moves";

describe("who may change a post", () => {
  const mine = { status: "draft", authorId: "me" } as const;
  const author = { userId: "me", role: "author" };

  it("an author changes own posts that are not live", () => {
    expect(mayChange(null, author)).toBe(true);
    expect(mayChange(mine, author)).toBe(true);
    expect(mayChange({ ...mine, authorId: "other" }, author)).toBe(false);
    expect(mayChange({ ...mine, status: "published" }, author)).toBe(false);
  });

  it("a publisher changes any post", () => {
    expect(mayChange({ status: "published", authorId: "other" }, { userId: "me", role: "editor" })).toBe(
      true,
    );
  });
});
