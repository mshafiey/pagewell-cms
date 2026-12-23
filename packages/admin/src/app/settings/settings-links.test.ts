import { describe, expect, it } from "vitest";
import { settingsLinks } from "./settings-links";

const paths = (role: string | undefined) => settingsLinks(role).map((link) => link.path);

describe("the screens under Settings", () => {
  it("are all there for the owner and an admin", () => {
    expect(paths("owner")).toEqual(["/settings/site", "/settings/search", "/settings/copy", "/webhook"]);
    expect(paths("admin")).toEqual(paths("owner"));
  });

  it("are hidden from people who may not change them", () => {
    expect(paths("editor")).toEqual([]);
    expect(paths("author")).toEqual([]);
    expect(paths(undefined)).toEqual([]);
  });
});
