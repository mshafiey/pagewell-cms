import type { Redirect } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { traceRedirect } from "./redirect-trace";

const r = (from: string, to: string): Redirect => ({
  id: from,
  from,
  to,
  status: 301,
  createdAt: "2026-01-01T00:00:00Z",
});

describe("traceRedirect", () => {
  it("returns the path when nothing matches", () => {
    expect(traceRedirect([r("/a", "/b")], "/x")).toEqual({ hops: [], final: "/x", problem: null });
  });
  it("follows a chain", () => {
    const t = traceRedirect([r("/a", "/b"), r("/b", "/c")], "/a");
    expect(t.final).toBe("/c");
    expect(t.hops).toHaveLength(2);
  });
  it("detects a loop", () => {
    expect(traceRedirect([r("/a", "/b"), r("/b", "/a")], "/a").problem).toBe("loop");
  });
});
