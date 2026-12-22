import { describe, expect, it } from "vitest";
import { mayManageSettings, mayReadMessages } from "./roles";

describe("the link to the visitors' messages", () => {
  it("shows for everyone but authors", () => {
    const shown = ["owner", "admin", "editor", "author", undefined].filter(mayReadMessages);
    expect(shown).toEqual(["owner", "admin", "editor"]);
  });
});

describe("the links and buttons for managing settings", () => {
  it("show for owners and admins only", () => {
    const shown = ["owner", "admin", "editor", "author", undefined].filter(mayManageSettings);
    expect(shown).toEqual(["owner", "admin"]);
  });
});
