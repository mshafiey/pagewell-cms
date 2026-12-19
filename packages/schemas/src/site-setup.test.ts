import { describe, expect, it } from "vitest";
import { PresetIdSchema } from "./sandbox.js";
import { SiteSetupInputSchema, SiteTypeSchema } from "./site-setup.js";

describe("site setup", () => {
  const setup = { name: "My site", locales: ["fa", "en"], type: "blog", samples: true };

  it("accepts a name, languages, a type and the sample choice", () => {
    expect(SiteSetupInputSchema.safeParse(setup).success).toBe(true);
  });

  it("names each language once", () => {
    expect(SiteSetupInputSchema.safeParse({ ...setup, locales: ["fa", "fa"] }).success).toBe(false);
  });

  it("core offers only general site types and samples; business types come with plugins", () => {
    expect(SiteTypeSchema.options).toEqual(["blog", "company"]);
    expect(PresetIdSchema.options).toEqual(["personal", "company"]);
  });
});
