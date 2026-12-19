import { describe, expect, it } from "vitest";
import { ChangeSiteInputSchema, parseSitePartKey, SiteChangeSchema } from "./site-draft.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";

describe("parseSitePartKey", () => {
  it("reads every kind of part", () => {
    expect(parseSitePartKey("look")).toEqual({ kind: "look" });
    expect(parseSitePartKey(`page:${ID}`)).toEqual({ kind: "page", id: ID });
    expect(parseSitePartKey(`list:${ID}`)).toEqual({ kind: "list", id: ID });
    expect(parseSitePartKey("menu:main:fa")).toEqual({ kind: "menu", menu: "main", locale: "fa" });
  });

  it.each(["", "page:x", `page:${ID}:fa`, "menu:main", "menu:main:xx", "menu:main:en:more", "settings"])(
    "refuses %j",
    (key) => {
      expect(parseSitePartKey(key)).toBeNull();
    },
  );
});

describe("site changes", () => {
  it("a field path never names a prototype key", () => {
    const set = (path: string) => ({ op: "set_section", page: ID, section: ID, path, value: "x" });
    expect(SiteChangeSchema.safeParse(set("data.items.2.title")).success).toBe(true);
    expect(SiteChangeSchema.safeParse(set("__proto__.x")).success).toBe(false);
  });

  it("includes the list changes", () => {
    const hide = { op: "hide_list", list: ID, hidden: true };
    expect(SiteChangeSchema.safeParse(hide).success).toBe(true);
  });

  it("needs a change and refuses an unknown part in seen", () => {
    const one = { op: "remove_page", page: ID };
    expect(ChangeSiteInputSchema.safeParse({ changes: [], seen: {} }).success).toBe(false);
    expect(ChangeSiteInputSchema.safeParse({ changes: [one], seen: { look: "r1" } }).success).toBe(true);
    expect(ChangeSiteInputSchema.safeParse({ changes: [one], seen: { settings: "r1" } }).success).toBe(false);
  });
});
