import { describe, expect, it } from "vitest";
import { settingsGroups } from "./settings-links";

const paths = (role: string | undefined) => settingsGroups(role).flatMap((g) => g.rows.map((r) => r.path));

describe("the screens under Settings", () => {
  it("are all there for the owner and an admin", () => {
    expect(paths("owner")).toEqual([
      "/settings/site",
      "/settings/people",
      "/pages",
      "/settings/menus",
      "/apps",
      "/get-found",
      "/settings/search",
      "/connect-ai",
      "/activity",
      "/settings/copy",
      "/webhook",
    ]);
    expect(paths("admin")).toEqual(paths("owner"));
  });

  it("are the pages and menus for an editor", () => {
    expect(paths("editor")).toEqual(["/pages", "/settings/menus"]);
  });

  it("are hidden from people who may not change them", () => {
    expect(paths("author")).toEqual([]);
    expect(paths(undefined)).toEqual([]);
  });
});
