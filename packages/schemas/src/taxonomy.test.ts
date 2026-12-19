import { describe, expect, it } from "vitest";
import { CreateCategoryInputSchema } from "./taxonomy.js";

const translations = [{ locale: "en", name: "Events", slug: "events" }];

describe("category icon and colour", () => {
  it("accepts known names, null, or nothing", () => {
    expect(CreateCategoryInputSchema.safeParse({ translations }).success).toBe(true);
    expect(CreateCategoryInputSchema.safeParse({ translations, icon: "leaf", color: "mint" }).success).toBe(
      true,
    );
    expect(CreateCategoryInputSchema.safeParse({ translations, icon: null, color: null }).success).toBe(true);
  });

  it("rejects unknown names", () => {
    expect(CreateCategoryInputSchema.safeParse({ translations, icon: "foo" }).success).toBe(false);
    expect(CreateCategoryInputSchema.safeParse({ translations, color: "#fff" }).success).toBe(false);
  });
});
