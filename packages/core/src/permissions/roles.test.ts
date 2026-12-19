import { RoleSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { roles } from "../db/schema/index.js";
import { createTestDb } from "../testing/index.js";
import { BUILTIN_ROLES, roleRank } from "./roles.js";

describe("built-in roles", () => {
  it("match RoleSchema and the role rows of the baseline migration (id and rank)", async () => {
    const db = await createTestDb();
    const rows = await db.select({ id: roles.id, rank: roles.rank }).from(roles);
    const inCode = Object.entries(BUILTIN_ROLES).map(([id, r]) => ({ id, rank: r.rank }));
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect(rows.sort(byId)).toEqual(inCode.sort(byId));
    expect(Object.keys(BUILTIN_ROLES).sort()).toEqual([...RoleSchema.options].sort());
  });

  it("rank the owner highest and the AI assistant lowest", () => {
    const ranks = RoleSchema.options.map(roleRank);
    expect(Math.max(...ranks)).toBe(roleRank("owner"));
    expect(Math.min(...ranks)).toBe(roleRank("ai_assistant"));
  });
});
