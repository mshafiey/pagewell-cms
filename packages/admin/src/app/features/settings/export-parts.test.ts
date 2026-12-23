import { ExportPartSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { EXPORT_PARTS } from "./settings.store";

describe("EXPORT_PARTS", () => {
  it("matches the schema, so Export all never drops a part", () => {
    expect([...EXPORT_PARTS]).toEqual(ExportPartSchema.options);
  });
});
