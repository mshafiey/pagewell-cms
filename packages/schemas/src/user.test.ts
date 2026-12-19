import { describe, expect, it } from "vitest";
import {
  ChangeDisplayNameInputSchema,
  DisplayNameSchema,
  EmailSchema,
  PermissionSchema,
  SAMPLE_AUTHOR_DOMAIN,
} from "./user.js";

describe("user schemas", () => {
  it("lowercases an email and refuses the sample-author domain", () => {
    expect(EmailSchema.parse("Owner@Site.test")).toBe("owner@site.test");
    expect(EmailSchema.safeParse(`writer${SAMPLE_AUTHOR_DOMAIN}`).success).toBe(false);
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
