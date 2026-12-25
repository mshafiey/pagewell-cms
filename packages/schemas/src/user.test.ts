import { describe, expect, it } from "vitest";
import {
  ChangeDisplayNameInputSchema,
  CreateUserInputSchema,
  DisplayNameSchema,
  EmailSchema,
  PermissionSchema,
  SAMPLE_AUTHOR_DOMAIN,
  UsernameSchema,
} from "./user.js";

describe("user schemas", () => {
  it("lowercases an email and refuses the sample-author domain", () => {
    expect(EmailSchema.parse("Owner@Site.test")).toBe("owner@site.test");
    expect(EmailSchema.safeParse(`writer${SAMPLE_AUTHOR_DOMAIN}`).success).toBe(false);
  });

  it("lowercases a username and refuses an email, spaces or a leading dot", () => {
    expect(UsernameSchema.parse(" Owner_1 ")).toBe("owner_1");
    for (const bad of ["ab", "a@b.c", "two words", ".hidden", "x".repeat(33)]) {
      expect(UsernameSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("says what is wrong with a username", () => {
    const problem = (name: string) => UsernameSchema.safeParse(name).error?.issues[0]?.message;
    expect(problem("ab")).toBe("Use at least 3 characters");
    expect(problem("x".repeat(33))).toBe("Use at most 32 characters");
    expect(problem("a@b.example")).toMatch(/^Use letters/);
  });

  it("creates a user with or without an email", () => {
    const user = { username: "writer", displayName: "Writer", role: "author" };
    expect(CreateUserInputSchema.safeParse(user).success).toBe(true);
    expect(CreateUserInputSchema.safeParse({ ...user, email: "w@site.test" }).success).toBe(true);
    expect(CreateUserInputSchema.safeParse({ ...user, username: undefined }).success).toBe(false);
  });

  it("takes a display name in an RTL or LTR script but no angle brackets", () => {
    expect(DisplayNameSchema.safeParse("نویسنده").success).toBe(true);
    expect(DisplayNameSchema.safeParse("Writer").success).toBe(true);
    expect(DisplayNameSchema.safeParse("<b>Writer</b>").success).toBe(false);
  });

  it("refuses a name change that also carries a role", () => {
    expect(ChangeDisplayNameInputSchema.safeParse({ displayName: "A", role: "owner" }).success).toBe(false);
  });

  it("accepts resource:action permissions only", () => {
    expect(PermissionSchema.safeParse("posts:publish").success).toBe(true);
    expect(PermissionSchema.safeParse("Posts:Publish").success).toBe(false);
    expect(PermissionSchema.safeParse("posts").success).toBe(false);
  });
});
