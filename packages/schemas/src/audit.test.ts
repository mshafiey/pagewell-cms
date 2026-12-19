import { describe, expect, it } from "vitest";
import { AuditListQuerySchema } from "./audit.js";

describe("AuditListQuerySchema", () => {
  it("accepts a real cursor and rejects junk", () => {
    const cursor = "2026-01-01T00:00:00.000Z|01HZZZZZZZZZZZZZZZZZZZZZZZ";
    expect(AuditListQuerySchema.safeParse({ cursor }).success).toBe(true);
    expect(AuditListQuerySchema.safeParse({ cursor: "nope" }).success).toBe(false);
  });
});
