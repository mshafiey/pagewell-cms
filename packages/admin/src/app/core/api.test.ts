import { describe, expect, it, vi } from "vitest";
import { Api, ApiError, errorMessage, problemLines, problemOf } from "./api";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("Api", () => {
  it("sends JSON to the admin API path with the session cookie", async () => {
    const fetcher = vi.fn(async () => json(200, { ok: true }));
    const result = await new Api(fetcher).post<{ ok: boolean }>("/auth/login", { login: "owner" });
    expect(result).toEqual({ ok: true });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/admin/auth/login");
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin", body: '{"login":"owner"}' });
  });

  it("uploads a file's raw bytes typed as the file", async () => {
    const fetcher = vi.fn(async () => json(201, { id: "m" }));
    const file = new Blob(["abc"], { type: "image/webp" });
    await new Api(fetcher).upload("PUT", "media/m/variants/480", file);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/admin/media/m/variants/480");
    expect(init).toMatchObject({ method: "PUT", body: file, headers: { "content-type": "image/webp" } });
  });

  it("turns an error answer into an ApiError with the server's code and message", async () => {
    const api = new Api(async () => json(409, { error: { code: "conflict", message: "Changed elsewhere" } }));
    await expect(api.get("pages")).rejects.toMatchObject({ status: 409, code: "conflict" });
  });

  it("keeps the problems per field, and names their places in the screen's words", async () => {
    const error = {
      code: "validation",
      message: "Invalid input",
      fields: { "a.name": ["Required", "Short"] },
    };
    const refused = await new Api(async () => json(400, { error })).post("x").catch((err: unknown) => err);
    expect(problemLines(refused, () => "Name")).toEqual(["Name: Required"]);
    expect(problemLines(new TypeError("offline"), () => "Name")).toEqual([]);
  });

  it("finds the first problem of one field or of a part of it", () => {
    const refused = new ApiError(400, "validation", "Invalid input", {
      "locales.0": ["Unknown language"],
      name: ["Required", "Short"],
    });
    expect(problemOf(refused, "name")).toBe("Required");
    expect(problemOf(refused, "locales")).toBe("Unknown language");
    expect(problemOf(refused, "local")).toBe("");
    expect(problemOf(new TypeError("offline"), "name")).toBe("");
  });

  it("calls onUnauthorized on a 401", async () => {
    const api = new Api(async () => json(401, { error: { code: "unauthenticated", message: "Sign in" } }));
    const onUnauthorized = vi.fn();
    api.onUnauthorized = onUnauthorized;
    await expect(api.get("auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it("reads an empty 204 answer as undefined", async () => {
    expect(await new Api(async () => new Response(null, { status: 204 })).post("x")).toBeUndefined();
  });
});

describe("errorMessage", () => {
  it("shows the server's message for a client error", () => {
    expect(errorMessage(new ApiError(400, "validation", "Invalid input"), "Failed")).toBe("Invalid input");
  });

  it("shows the fallback for a server error or a network failure", () => {
    expect(errorMessage(new ApiError(500, "internal", "boom"), "Failed")).toBe("Failed");
    expect(errorMessage(new TypeError("offline"), "Failed")).toBe("Failed");
  });
});
