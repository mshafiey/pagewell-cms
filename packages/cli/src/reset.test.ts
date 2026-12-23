import { completeSetup, createSetupLink } from "@pagewell/core";
import { afterEach, describe, expect, it } from "vitest";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { resetOwner, setupLink } from "./owner-links.js";
import { openSite } from "./site.js";

let remove = async () => {};
afterEach(() => remove());

const LOCAL = { PAGEWELL_SECRET: TEST_SECRET, PORT: "3300" };

async function projectWithOwner() {
  const p = await tempProject();
  remove = p.remove;
  const site = await openSite(p.dir, LOCAL, () => {});
  const link = await createSetupLink(site.deps);
  if (!link) throw new Error("an owner exists already");
  const owner = { username: "owner", displayName: "Site Owner", password: "a long owner password for tests" };
  await completeSetup(site.deps, { token: link.token, ...owner });
  await site.close();
  return p.dir;
}

describe("reset-owner", () => {
  it("prints a one-time reset link for the only owner", async () => {
    const dir = await projectWithOwner();
    const printed = lines();
    expect(await resetOwner(dir, LOCAL, printed.out)).toBe(0);
    expect(printed.text()).toMatch(/http:\/\/localhost:3300\/admin\/login\/set-password#token=\S+/);
    expect(printed.text()).toMatch(/valid 15 minutes/);
  });

  it("refuses a username that is not an active owner", async () => {
    const dir = await projectWithOwner();
    await expect(resetOwner(dir, LOCAL, lines().out, { username: "someone" })).rejects.toThrow(
      "No active owner with this username",
    );
  });

  it("refuses a site with no owner yet", async () => {
    const p = await tempProject();
    remove = p.remove;
    await expect(resetOwner(p.dir, LOCAL, lines().out)).rejects.toThrow(/No active owner/);
  });

  it("points setup-link to reset-owner once an owner exists", async () => {
    const dir = await projectWithOwner();
    const printed = lines();
    expect(await setupLink(dir, LOCAL, printed.out)).toBe(1);
    expect(printed.text()).toMatch(/Run: npx pagewell reset-owner/);
  });
});
