import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEST_SECRET } from "./cli.test-utils.js";
import { readEnv, siteSettings } from "./env.js";

describe("readEnv", () => {
  it("reads the .env file and lets the process environment win", async () => {
    const dir = await mkdtemp(join(tmpdir(), "pw-env-"));
    await writeFile(join(dir, ".env"), "PORT=4000\nPUBLIC_URL=https://from-file.example\n");
    const env = readEnv(dir, { PORT: "5000" });
    expect(env.PORT).toBe("5000");
    expect(env.PUBLIC_URL).toBe("https://from-file.example");
    await rm(dir, { recursive: true });
  });

  it("works without a .env file", () => {
    expect(readEnv("/nowhere", { A: "1" })).toEqual({ A: "1" });
  });
});

describe("siteSettings", () => {
  it("runs locally on localhost with a secret made up for this run", () => {
    const s = siteSettings("/site", { PORT: "3100" });
    expect(s.config).toMatchObject({ env: "local", adminOrigin: "http://localhost:3100" });
    expect(s.config.authSecret.length).toBeGreaterThanOrEqual(32);
    expect(s.dataDir).toBe("/site/data");
    expect(s.notes).toEqual([expect.stringMatching(/PAGEWELL_SECRET is not set/)]);
  });

  it("uses the public address and the secret in production", () => {
    const env = { NODE_ENV: "production", PUBLIC_URL: "https://site.example/", PAGEWELL_SECRET: TEST_SECRET };
    const s = siteSettings("/site", { ...env, PAGEWELL_DATA_DIR: "/var/site" });
    expect(s.config).toEqual({
      env: "production",
      adminOrigin: "https://site.example",
      authSecret: TEST_SECRET,
    });
    expect(s.dataDir).toBe("/var/site");
    expect(s.notes).toEqual([]);
  });

  it("refuses production with a missing setting and names it, never a value", () => {
    const run = () => siteSettings("/site", { NODE_ENV: "production", PAGEWELL_SECRET: TEST_SECRET });
    expect(run).toThrow("Missing PUBLIC_URL. Run: npx pagewell doctor");
  });

  it("stays local for dev even in production", () => {
    const s = siteSettings("/site", { NODE_ENV: "production" }, { mode: "local", port: "3001" });
    expect(s.config.adminOrigin).toBe("http://localhost:3001");
  });

  it("uses port 3000 for a blank PORT, as in .env.example", () => {
    expect(siteSettings("/site", { PORT: "" }).port).toBe(3000);
    expect(siteSettings("/site", { PORT: "  " }).port).toBe(3000);
  });

  it("refuses a port that is not a number", () => {
    expect(() => siteSettings("/site", {}, { port: "abc" })).toThrow(/whole number/);
  });
});
