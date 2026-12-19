import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toJsonSchema } from "./json-schema.js";

describe("toJsonSchema", () => {
  it("describes a Zod object without the $schema key", () => {
    const json = toJsonSchema(z.object({ q: z.string().min(1) }));
    expect(json).toMatchObject({ type: "object", required: ["q"] });
    expect(json).not.toHaveProperty("$schema");
  });
  it("leaves out a pattern with a Unicode class (some MCP clients refuse the tool), keeps a plain one", () => {
    const input = z.object({
      slug: z.string().regex(/^[\p{Ll}\p{Nd}]+$/u),
      id: z.string().regex(/^[0-9A-Z]{26}$/),
    });
    expect(toJsonSchema(input).properties).toEqual({
      slug: { type: "string" },
      id: { type: "string", pattern: "^[0-9A-Z]{26}$" },
    });
  });
  it("falls back to a free object for a non-Zod parser", () => {
    expect(toJsonSchema({ safeParse: () => ({ success: true }) })).toEqual({ type: "object" });
  });
});
