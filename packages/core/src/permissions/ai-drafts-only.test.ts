import type { Role } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { Actor } from "../actor.js";
import { can, requireLiveRight, requirePermission } from "./permissions.js";
import { BUILTIN_ROLES, CORE_PERMISSIONS } from "./roles.js";

// Red line: the AI creates and edits drafts only (ADR 0007). Each test runs for an AI acting
// for every role, the owner included.
const ROLES = Object.keys(BUILTIN_ROLES) as Role[];
const ai = (role: Role): Actor => ({ type: "ai", userId: "u", role, clientId: "c" });
const NOT_FOR_AI = /:(publish|delete|manage)$|^(settings|users|plugins|audit):/;

describe.each(ROLES)("an AI acting for a user with role %s", (role) => {
  it("cannot publish", () => {
    expect(can(ai(role), "posts:publish")).toBe(false);
    expect(can(ai(role), "pages:publish")).toBe(false);
  });

  it("cannot delete", () => {
    for (const p of CORE_PERMISSIONS.filter((p) => p.endsWith(":delete"))) {
      expect(can(ai(role), p)).toBe(false);
    }
  });

  it("cannot change settings, users or plugins", () => {
    for (const p of ["settings:manage", "users:manage", "plugins:manage"] as const) {
      expect(() => requirePermission(ai(role), p)).toThrow(expect.objectContaining({ code: "forbidden" }));
    }
  });

  it("holds no core permission to publish, delete, manage or read the audit log", () => {
    const granted = CORE_PERMISSIONS.filter((p) => can(ai(role), p));
    expect(granted.filter((p) => NOT_FOR_AI.test(p))).toEqual([]);
  });

  it("is told it changes drafts only when it touches a live item", () => {
    expect(() => requireLiveRight(ai(role), "posts:edit", { kind: "post", status: "published" })).toThrow(
      expect.objectContaining({ code: "forbidden", message: expect.stringMatching(/drafts only/) }),
    );
  });
});

describe("an AI acting for the owner", () => {
  it("can create and edit drafts", () => {
    for (const p of ["posts:create", "posts:edit", "pages:create", "pages:edit", "media:create"] as const) {
      expect(can(ai("owner"), p)).toBe(true);
    }
  });

  it("gets no more than its user's role: an author's AI edits only own posts", () => {
    expect(can(ai("author"), "posts:edit")).toBe(false);
    expect(can(ai("author"), "posts:edit_own")).toBe(true);
  });

  it("gets no more than ai_assistant: the owner's AI cannot create taxonomy terms", () => {
    expect(can(ai("owner"), "taxonomy:create")).toBe(false);
  });
});

describe("requireLiveRight for a person", () => {
  it("lets an editor change a live page", () => {
    const user: Actor = { type: "user", userId: "u", role: "editor" };
    expect(() => requireLiveRight(user, "pages:edit", { kind: "page", status: "published" })).not.toThrow();
  });

  it("refuses an author with forbidden", () => {
    const user: Actor = { type: "user", userId: "u", role: "author" };
    expect(() => requireLiveRight(user, "pages:edit", { kind: "page", status: "published" })).toThrow(
      expect.objectContaining({ code: "forbidden" }),
    );
  });

  it("names a scheduled item's state in the AI's refusal", () => {
    expect(() => requireLiveRight(ai("owner"), "pages:edit", { kind: "page", status: "scheduled" })).toThrow(
      /scheduled to go live/,
    );
  });
});
