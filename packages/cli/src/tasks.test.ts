import { afterEach, describe, expect, it } from "vitest";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { jobsRun, migrate, setupLink } from "./tasks.js";

let remove = async () => {};
afterEach(() => remove());

async function project() {
  const p = await tempProject();
  remove = p.remove;
  return p.dir;
}

const LOCAL = { PAGEWELL_SECRET: TEST_SECRET, PORT: "3200" };

describe("one-off commands", () => {
  it("migrate makes the database and says it is up to date", async () => {
    const dir = await project();
    const printed = lines();
    expect(await migrate(dir, LOCAL, printed.out)).toBe(0);
    expect(printed.text()).toMatch(/Database is up to date .*Plugin migrations applied: 0\./);
  });

  it("setup-link prints a one-time link on the local address", async () => {
    const dir = await project();
    const printed = lines();
    expect(await setupLink(dir, LOCAL, printed.out)).toBe(0);
    expect(printed.text()).toMatch(/http:\/\/localhost:3200\/admin\/setup#token=\S+/);
  });

  it("setup-link uses the public address in production", async () => {
    const dir = await project();
    const printed = lines();
    const env = { NODE_ENV: "production", PUBLIC_URL: "https://site.example", PAGEWELL_SECRET: TEST_SECRET };
    expect(await setupLink(dir, env, printed.out)).toBe(0);
    expect(printed.text()).toMatch(/https:\/\/site\.example\/admin\/setup#token=/);
  });

  it("jobs run runs the jobs once and lists them", async () => {
    const dir = await project();
    const printed = lines();
    expect(await jobsRun(dir, LOCAL, printed.out)).toBe(0);
    expect(printed.text()).toMatch(/^Jobs ran: \S/m);
  });
});
