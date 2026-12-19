import { PostSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { AppError, toErrorResponse } from "./errors.js";

describe("AppError", () => {
  it("takes its HTTP status from the code", () => {
    expect(new AppError("not_found", "Post not found").status).toBe(404);
    expect(new AppError("forbidden", "No").status).toBe(403);
    expect(new AppError("conflict", "Slug taken").status).toBe(409);
  });
});

describe("toErrorResponse", () => {
  it("maps an AppError to its status, code and message", () => {
    const res = toErrorResponse(new AppError("conflict", "Slug taken", { slug: ["Already used"] }));
    expect(res).toEqual({
      status: 409,
      body: { error: { code: "conflict", message: "Slug taken", fields: { slug: ["Already used"] } } },
    });
  });

  it("leaves out fields when the AppError has none", () => {
    expect(toErrorResponse(new AppError("unauthenticated", "Sign in")).body.error).not.toHaveProperty(
      "fields",
    );
  });

  it("maps a Zod error to 400 with messages per field path", () => {
    const parsed = PostSchema.safeParse({ id: 1 });
    expect(parsed.success).toBe(false);
    const res = toErrorResponse(parsed.error);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("validation");
    expect(res.body.error.fields?.id?.length).toBeGreaterThan(0);
  });

  it("uses `_` for a Zod issue on the root value", () => {
    const parsed = PostSchema.safeParse("not an object");
    expect(toErrorResponse(parsed.error).body.error.fields).toHaveProperty("_");
  });

  it("hides the message of unknown errors behind a generic 500", () => {
    const res = toErrorResponse(new Error("SQLITE_ERROR: no such table: users SELECT * FROM users"));
    expect(res).toEqual({ status: 500, body: { error: { code: "internal", message: "Internal error" } } });
  });

  it("hides the message of an AppError with code internal", () => {
    expect(toErrorResponse(new AppError("internal", "SELECT secret FROM x")).body.error.message).toBe(
      "Internal error",
    );
  });

  it("keeps a `__proto__` field key as a plain own key", () => {
    const err = Object.assign(new Error("z"), {
      name: "ZodError",
      issues: [{ path: ["__proto__"], message: "bad" }],
    });
    const fields = toErrorResponse(err).body.error.fields ?? {};
    expect(Object.hasOwn(fields, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(fields)).toBe(Object.prototype);
  });

  it("treats thrown non-errors as internal", () => {
    expect(toErrorResponse("boom").status).toBe(500);
    expect(toErrorResponse(undefined).status).toBe(500);
  });
});
