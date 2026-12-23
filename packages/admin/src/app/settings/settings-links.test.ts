import { describe, expect, it } from "vitest";
import { settingsLinks } from "./settings-links";

const paths = (role: string | undefined) => settingsLinks(role).map((link) => link.path);

describe("the screens under Settings", () => {
  it("are all there for the owner and an admin", () => {
    expect(paths("owner")).toEqual([
      "/settings/site",
      "/settings/menus",
      "/settings/categories",
      "/settings/old-addresses",
      "/settings/search",
      "/settings/people",
      "/settings/copy",
      "/webhook",
    ]);
    expect(paths("admin")).toEqual(paths("owner"));
  });

  it("are the menus, categories and old addresses for an editor", () => {
    expect(paths("editor")).toEqual(["/settings/menus", "/settings/categories", "/settings/old-addresses"]);
  });

  it("are hidden from people who may not change them", () => {
    expect(paths("author")).toEqual([]);
    expect(paths(undefined)).toEqual([]);
  });
});
