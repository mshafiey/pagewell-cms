import { afterEach, describe, expect, it } from "vitest";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { diagnose, doctor } from "./doctor.js";

let remove = async () => {};
afterEach(() => remove());

async function project(config?: string | null) {
  const p = await tempProject(config);
  remove = p.remove;
  return p.dir;
}

const READY = {
  PAGEWELL_SECRET: TEST_SECRET,
  PUBLIC_URL: "https://site.example",
  TURNSTILE_SITE_KEY: "test-site-key",
  TURNSTILE_SECRET_KEY: "test-only-turnstile-secret",
  PAGEWELL_PROXY_HEADER: "none",
};

describe("doctor", () => {
  it("prints set or missing for each setting and never a value", async () => {
    const dir = await project();
    const printed = lines();
    const code = await doctor(dir, { PAGEWELL_SECRET: TEST_SECRET, PORT: "8080" }, printed.out);
    expect(code).toBe(1);
    const text = printed.text();
    expect(text).not.toContain(TEST_SECRET);
    expect(text).not.toContain("8080");
    expect(text).toMatch(/set\s+PAGEWELL_SECRET/);
    expect(text).toMatch(/missing\s+PUBLIC_URL/);
    expect(text).toMatch(/set\s+PORT/);
    expect(text).toMatch(/missing\s+PAGEWELL_DATA_DIR\s+optional/);
    expect(text).toMatch(/missing\s+TURNSTILE_SITE_KEY/);
    expect(text).toMatch(/4 missing/);
  });

  it("passes when every required setting is set", async () => {
    const dir = await project();
    const printed = lines();
    expect(await doctor(dir, READY, printed.out)).toBe(0);
    expect(printed.all.at(-1)).toMatch(/^Ready/);
  });

  it("prints JSON without values for AI agents", async () => {
    const dir = await project();
    const printed = lines();
    expect(await doctor(dir, READY, printed.out, { json: true })).toBe(0);
    expect(printed.text()).not.toContain(TEST_SECRET);
    const report = JSON.parse(printed.text());
    expect(report.missing).toBe(0);
    expect(report.checks).toContainEqual(expect.objectContaining({ name: "PAGEWELL_SECRET", state: "set" }));
  });

  it("reports a missing config and an old Node", async () => {
    const dir = await project(null);
    const checks = await diagnose(dir, READY, "22.16.0");
    expect(checks[0]).toMatchObject({ name: "Node 22.16.0", state: "missing" });
    expect(checks[1]).toMatchObject({ name: "pagewell.config.ts", state: "missing" });
  });

  it("treats a blank value as missing", async () => {
    const dir = await project();
    const checks = await diagnose(dir, { ...READY, PUBLIC_URL: "  " });
    expect(checks.find((c) => c.name === "PUBLIC_URL")?.state).toBe("missing");
  });
});
