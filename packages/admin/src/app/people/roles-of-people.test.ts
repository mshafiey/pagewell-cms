import { RoleSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { mayChange, ROLES, rolesToGive } from "./roles-of-people";

const me = (role: string) => ({ userId: "ME", username: "me", email: null, role });

describe("the roles of people", () => {
  it("are all the server's roles, from the most to the least power", () => {
    expect(ROLES.map((r) => r.role)).toEqual(RoleSchema.options);
  });

  it("can be given only below one's own", () => {
    expect(rolesToGive("owner").map((r) => r.role)).toEqual(["admin", "editor", "author"]);
    expect(rolesToGive("admin").map((r) => r.role)).toEqual(["editor", "author"]);
    expect(rolesToGive(undefined)).toEqual([]);
  });

  it("let a person change others below them, never themself", () => {
    expect(mayChange(me("admin"), { id: "A", role: "editor" })).toBe(true);
    expect(mayChange(me("admin"), { id: "A", role: "admin" })).toBe(false);
    expect(mayChange(me("owner"), { id: "ME", role: "owner" })).toBe(false);
  });
});
