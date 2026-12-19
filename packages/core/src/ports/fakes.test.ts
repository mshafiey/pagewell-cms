import { describe, expect, it } from "vitest";
import { createLogger } from "../logger.js";
import { memoryAssets } from "./assets.js";
import { fakeCaptcha } from "./captcha.js";
import { recordingEmail } from "./email.js";
import { memoryLogSink } from "./log-sink.js";

const mail = { to: "owner@example.test", subject: "Sign in", html: "<p>Hi</p>", text: "Hi" };

describe("fakeCaptcha", () => {
  it("accepts its token on its host only, and records each check", async () => {
    const captcha = fakeCaptcha();
    expect(await captcha.verify({ token: "pass", hostname: "admin.example.test" })).toBe(true);
    expect(await captcha.verify({ token: "pass", hostname: "other.test" })).toBe(false);
    expect(await captcha.verify({ token: "wrong", hostname: "admin.example.test" })).toBe(false);
    expect(captcha.calls).toHaveLength(3);
  });

  it("shows no widget unless a site key is given", () => {
    expect(fakeCaptcha().siteKey).toBeUndefined();
    expect(fakeCaptcha({ siteKey: "public-key" }).siteKey).toBe("public-key");
  });
});

describe("recordingEmail", () => {
  it("keeps each sent email in the outbox", async () => {
    const email = recordingEmail();
    expect(await email.send(mail)).toBe(true);
    expect(email.outbox).toEqual([mail]);
  });

  it("returns false and keeps nothing when it is failing", async () => {
    const email = recordingEmail({ failing: true });
    expect(await email.send(mail)).toBe(false);
    expect(email.outbox).toEqual([]);
  });
});

describe("memoryAssets", () => {
  it("reads text and byte files, and null for a missing one", async () => {
    const assets = memoryAssets({ "samples/a.txt": "سلام", "samples/b.bin": new Uint8Array([1, 2]) });
    expect(new TextDecoder().decode((await assets.read("samples/a.txt")) ?? undefined)).toBe("سلام");
    expect(new Uint8Array((await assets.read("samples/b.bin")) ?? new ArrayBuffer(0))).toEqual(
      new Uint8Array([1, 2]),
    );
    expect(await assets.read("samples/none")).toBeNull();
  });

  it("does not treat inherited object keys as files", async () => {
    expect(await memoryAssets({}).read("constructor")).toBeNull();
  });
});

describe("memoryLogSink", () => {
  it("keeps each log line, parsed, with its level", () => {
    const log = memoryLogSink();
    createLogger("req-1", log.sink).warn("slow", { ms: 3 });
    expect(log.entries).toEqual([
      { level: "warn", record: { ms: 3, level: "warn", message: "slow", requestId: "req-1" } },
    ]);
  });
});
