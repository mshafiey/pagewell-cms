import type { Role } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { Actor } from "../actor.js";
import { can, isAiSafe, registerPermissions, requirePermission } from "./permissions.js";
import { BUILTIN_ROLES, CORE_PERMISSIONS, type CorePermission } from "./roles.js";

const user = (role: Role): Actor => ({ type: "user", userId: "u", role });
const ai = (role: Role): Actor => ({ type: "ai", userId: "u", role, clientId: "c" });
const ROLES = Object.keys(BUILTIN_ROLES) as Role[];

// Every role × every core permission. Columns: owner, admin, editor, author, ai_assistant.
const MATRIX: [CorePermission, [boolean, boolean, boolean, boolean, boolean]][] = [
  ["posts:read", [true, true, true, true, true]],
  ["posts:create", [true, true, true, true, true]],
  ["posts:edit", [true, true, true, false, true]],
  ["posts:edit_own", [false, false, false, true, true]],
  ["posts:publish", [true, true, true, false, false]],
  ["posts:delete", [true, true, true, false, false]],
  ["pages:read", [true, true, true, true, true]],
  ["pages:create", [true, true, true, false, true]],
  ["pages:edit", [true, true, true, false, true]],
  ["pages:publish", [true, true, true, false, false]],
  ["pages:delete", [true, true, true, false, false]],
  ["media:read", [true, true, true, true, true]],
  ["media:create", [true, true, true, true, true]],
  ["media:edit", [true, true, true, false, false]],
  ["media:delete", [true, true, true, false, false]],
  ["taxonomy:read", [true, true, true, true, true]],
  ["taxonomy:create", [true, true, true, false, false]],
  ["taxonomy:edit", [true, true, true, false, false]],
  ["taxonomy:delete", [true, true, true, false, false]],
  ["users:manage", [true, true, false, false, false]],
  ["settings:manage", [true, true, false, false, false]],
  ["plugins:manage", [true, true, false, false, false]],
  ["audit:read", [true, true, false, false, false]],
  ["messages:manage", [true, true, true, false, false]],
  ["business:read", [true, true, true, true, true]],
  ["business:edit_draft", [true, true, false, false, true]],
  ["ai_notes:read", [true, true, false, false, true]],
  ["ai_notes:create", [true, true, false, false, false]],
  ["ai_notes:edit", [true, true, false, false, true]],
  ["ai_notes:delete", [true, true, false, false, false]],
];

describe("role matrix", () => {
  it("covers every core permission", () => {
    expect(MATRIX.map(([p]) => p).sort()).toEqual([...CORE_PERMISSIONS].sort());
  });

  describe.each(MATRIX)("%s", (permission, allowed) => {
    it.each(ROLES.map((role, i) => [role, allowed[i]] as const))("%s → %s", (role, expected) => {
      expect(can(user(role), permission)).toBe(expected);
    });
  });
});

describe("requirePermission", () => {
  it("throws forbidden without the permission", () => {
    expect(() => requirePermission(user("author"), "posts:publish")).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });

  it("passes with the permission", () => {
    expect(() => requirePermission(user("editor"), "posts:publish")).not.toThrow();
  });

  it("denies a permission nobody registered", () => {
    expect(can(user("owner"), "nothing:here")).toBe(false);
  });
});

describe("plugin permissions", () => {
  registerPermissions([
    { permission: "shop_orders:read", roles: ["owner", "editor", "ai_assistant"] },
    { permission: "shop_orders:remove", roles: ["owner", "editor"] },
    { permission: "newsletter:send_draft", roles: ["editor", "ai_assistant"] },
  ]);

  it("are granted to the listed roles only", () => {
    expect(can(user("editor"), "shop_orders:read")).toBe(true);
    expect(can(user("admin"), "shop_orders:read")).toBe(false);
  });

  it("reach an AI actor when both its user's role and ai_assistant have them", () => {
    expect(can(ai("owner"), "shop_orders:read")).toBe(true);
    expect(can(ai("editor"), "newsletter:send_draft")).toBe(true);
    expect(can(ai("owner"), "newsletter:send_draft")).toBe(false);
  });

  it("never reach the AI unless AI-safe", () => {
    expect(can(user("editor"), "shop_orders:remove")).toBe(true);
    expect(can(ai("editor"), "shop_orders:remove")).toBe(false);
  });

  it("refuse a core resource", () => {
    expect(() => registerPermissions([{ permission: "posts:approve", roles: ["author"] }])).toThrow(/core/);
  });

  it("refuse a name registered twice", () => {
    expect(() => registerPermissions([{ permission: "shop_orders:read", roles: [] }])).toThrow(/already/);
  });

  it("refuse a name that is not resource:action", () => {
    expect(() => registerPermissions([{ permission: "Shop:Read", roles: [] }])).toThrow();
  });
});

describe("isAiSafe", () => {
  it.each(["shop:read", "shop:create", "shop:edit", "shop:edit_own", "newsletter:send_draft"])(
    "allows %s",
    (permission) => expect(isAiSafe(permission)).toBe(true),
  );

  it.each([
    "shop:orders_delete",
    "shop:remove_product",
    "shop:unpublish",
    "newsletter:send",
    "shop:publish_draft",
    "shop:delete_draft",
    "shop:trash_draft",
    "shop:purge_draft",
    "forms:export_submissions",
    "config:manage",
    "roles:edit",
    "users:read",
    "audit:read",
  ])("refuses %s, and a plugin cannot grant it to ai_assistant", (permission) => {
    expect(isAiSafe(permission)).toBe(false);
    expect(() => registerPermissions([{ permission, roles: ["ai_assistant"] }])).toThrow(/AI-safe|core/);
  });

  it("holds for every built-in ai_assistant permission", () => {
    expect(BUILTIN_ROLES.ai_assistant.permissions.filter((p) => !isAiSafe(p))).toEqual([]);
  });
});
