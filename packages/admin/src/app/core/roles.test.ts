import { describe, expect, it } from "vitest";
import { mayManageSettings } from "./roles";

describe("the links and buttons for managing settings", () => {
  it("show for owners and admins only", () => {
    const shown = ["owner", "admin", "editor", "author", undefined].filter(mayManageSettings);
    expect(shown).toEqual(["owner", "admin"]);
  });
});
