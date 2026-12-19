import { describe, expect, it } from "vitest";
import { createLogger, type LogLevel, redact, scrub } from "./logger.js";

function capture() {
  const out: { level: LogLevel; data: Record<string, unknown> }[] = [];
  const log = createLogger("req-42", (level, line) => out.push({ level, data: JSON.parse(line) }));
  return { log, out };
}

describe("logger", () => {
  it("writes one JSON line with level, message and request id", () => {
    const { log, out } = capture();
    log.warn("slow query", { ms: 12 });
    expect(out).toEqual([
      { level: "warn", data: { ms: 12, level: "warn", message: "slow query", requestId: "req-42" } },
    ]);
  });

  it("does not let fields overwrite the request id or message", () => {
    const { log, out } = capture();
    log.info("real", { requestId: "fake", message: "fake" });
    expect(out[0]?.data).toMatchObject({ requestId: "req-42", message: "real" });
  });

  it("redacts secret-looking fields, also nested", () => {
    const { log, out } = capture();
    log.info("login", { user: "u1", sessionToken: "abc", nested: { Authorization: "Bearer x", ok: 1 } });
    expect(out[0]?.data).toMatchObject({
      user: "u1",
      sessionToken: "[redacted]",
      nested: { Authorization: "[redacted]", ok: 1 },
    });
    expect(JSON.stringify(out)).not.toContain("abc");
  });

  it("redacts JWT headers and session ids", () => {
    const { log, out } = capture();
    log.info("req", { headers: { "X-Jwt-Assertion": "eyJx.y.z" }, sessionId: "s1", authorId: "u2" });
    expect(out[0]?.data).toMatchObject({
      headers: { "X-Jwt-Assertion": "[redacted]" },
      sessionId: "[redacted]",
      authorId: "u2",
    });
  });

  it("never throws on values JSON cannot serialize", () => {
    const { log, out } = capture();
    const bad = {
      get boom() {
        throw new Error("getter");
      },
    };
    expect(() => log.error("x", { bad })).not.toThrow();
    log.info("big", { n: 10n });
    expect(out[0]?.data).toMatchObject({ message: "x", logError: "fields not serializable" });
    expect(out[1]?.data.n).toBe("10");
  });

  it("keeps Persian text as is", () => {
    const { log, out } = capture();
    log.info("saved", { title: "سلام دنیا" });
    expect(out[0]?.data.title).toBe("سلام دنیا");
  });
});

describe("token-looking text", () => {
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";

  it("is scrubbed from messages, string fields and error messages", () => {
    const { log, out } = capture();
    log.error(`call failed with Bearer abc.DEF-123 for ${jwt}`, {
      url: "https://hooks.test/notify?token=s3cr3t&site=demo",
      cause: new Error("bad password=hunter2 given"),
    });
    const line = JSON.stringify(out[0]?.data);
    for (const leak of ["abc.DEF-123", jwt, "s3cr3t", "hunter2"]) expect(line).not.toContain(leak);
    expect(out[0]?.data).toMatchObject({
      message: "call failed with [redacted] for [redacted]",
      url: "https://hooks.test/notify?[redacted]&site=demo",
    });
  });

  it("leaves normal text alone, also Persian", () => {
    expect(scrub("saved post 12 in 3 ms: سلام دنیا")).toBe("saved post 12 in 3 ms: سلام دنیا");
  });
});

describe("redact", () => {
  it("logs errors as name and message only (no stack)", () => {
    expect(redact(new TypeError("bad"))).toEqual({ name: "TypeError", message: "bad" });
  });

  it("cuts the values of a failed query from the error (Drizzle's `\\nparams:` suffix)", () => {
    const failed = new Error('Failed query: insert into "users" ("email") values (?)\nparams: a@b.c');
    expect(redact(failed)).toEqual({
      name: "Error",
      message: 'Failed query: insert into "users" ("email") values (?)',
    });
  });

  it("redacts inside arrays and stops at a max depth", () => {
    expect(redact([{ password: "p" }])).toEqual([{ password: "[redacted]" }]);
    expect(redact({ a: { b: { c: { d: { e: 1 } } } } })).toEqual({ a: { b: { c: { d: "[depth]" } } } });
  });
});
