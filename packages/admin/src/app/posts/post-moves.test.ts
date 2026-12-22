import type { ContentStatus } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { mayChange, mayScheduleOrTrash, movesFor } from "./post-moves";

const targets = (status: ContentStatus, role: string) => movesFor(status, role).map((m) => m.to);

describe("the buttons that move a post", () => {
  it("let publishers put it live and take it offline", () => {
    expect(targets("draft", "editor")).toEqual(["in_review", "published"]);
    expect(targets("in_review", "owner")).toEqual(["draft", "published"]);
    expect(targets("scheduled", "admin")).toEqual(["draft", "published"]);
    expect(targets("published", "owner")).toEqual(["draft"]);
  });

  it("let an author only ask for approval or take the request back", () => {
    expect(targets("draft", "author")).toEqual(["in_review"]);
    expect(targets("in_review", "author")).toEqual(["draft"]);
    expect(targets("published", "author")).toEqual([]);
  });
});

describe("a publish time and the trash", () => {
  it("are offered to publishers, for a post that is not live or scheduled yet", () => {
    expect(mayScheduleOrTrash("draft", "editor")).toBe(true);
    expect(mayScheduleOrTrash("in_review", "owner")).toBe(true);
    expect(mayScheduleOrTrash("scheduled", "owner")).toBe(false);
    expect(mayScheduleOrTrash("draft", "author")).toBe(false);
  });
});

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
