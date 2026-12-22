import { copyFile, mkdir, readFile, truncate, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { completeSetup, createSetupLink, runWeeklyBackup, uploadMedia } from "@pagewell/core";
import { afterEach, describe, expect, it } from "vitest";
import { run } from "./cli.js";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { type OpenSite, openSite } from "./site.js";

const LOCAL = { PAGEWELL_SECRET: TEST_SECRET, PORT: "3400" };
const removes: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const remove of removes.splice(0)) await remove();
});

/** A project with its owner; `fill` runs on the open site. */
async function project(fill: (site: OpenSite, ownerId: string) => Promise<void> = async () => {}) {
  const p = await tempProject();
  removes.push(p.remove);
  const site = await openSite(p.dir, LOCAL, () => {});
  const link = await createSetupLink(site.deps);
  if (!link) throw new Error("an owner exists already");
  const owner = { username: "owner", displayName: "Site Owner", password: "a long owner password for tests" };
  const { userId } = await completeSetup(site.deps, { token: link.token, ...owner });
  await fill(site, userId);
  await site.close();
  return p.dir;
}

/** The smallest file the library takes. */
const PDF = new TextEncoder().encode("%PDF-1.7\n");

/** A site with one file in its library, its export file and the address of the file. */
async function oldSite() {
  let backup = "";
  let key = "";
  const dir = await project(async ({ deps }, userId) => {
    const input = { filename: "list.pdf", mimeType: "application/pdf" as const, size: PDF.length, alt: [] };
    const actor = { type: "user" as const, userId, role: "owner" as const };
    key = (await uploadMedia(deps, actor, input, PDF.slice().buffer)).key;
    backup = (await runWeeklyBackup(deps)).key;
  });
  return { data: join(dir, "data"), file: join(dir, "data", backup), key };
}

async function pagewell(dir: string, ...argv: string[]) {
  const printed = lines();
  const code = await run(argv, dir, printed.out, LOCAL);
  return { code, text: printed.text() };
}

describe("pagewell import", () => {
  it("fills an empty site from a backup file and copies the media files", async () => {
    const old = await oldSite();
    const dir = await project();
    const { code, text } = await pagewell(dir, "import", old.file, "--media", old.data);
    expect(code).toBe(0);
    expect(text).toMatch(/Imported 0 posts, 0 pages, 0 app items and the list of 1 media files/);
    expect(text).toMatch(/Copied 1 media files/);
    expect(await readFile(join(dir, "data", old.key))).toEqual(Buffer.from(PDF));
    await expect(pagewell(dir, "import", old.file)).rejects.toThrow(/has content already/);
  });

  it("names the missing files and adds them later, also from a folder without subfolders", async () => {
    const old = await oldSite();
    const dir = await project();
    const first = await pagewell(dir, "import", old.file);
    expect(first.text).toContain(`1 media files are missing:\n  ${old.key}`);
    const flat = join(dir, "photos");
    await mkdir(flat);
    await copyFile(join(old.data, old.key), join(flat, old.key.split("/").at(-1) as string));
    const second = await pagewell(dir, "import", "--media", "photos");
    expect(second).toMatchObject({ code: 0, text: expect.stringMatching(/Copied 1 media files\.$/) });
  });

  it("prints every problem of a bad file and writes nothing", async () => {
    const dir = await project();
    await writeFile(join(dir, "bad.json"), JSON.stringify({ format: "other", version: 1, tables: {} }));
    const { code, text } = await pagewell(dir, "import", "bad.json");
    expect(code).toBe(1);
    expect(text).toMatch(/Nothing was imported\. The file has 2 problem\(s\)/);
    expect(text).toMatch(/not a Pagewell export file/);
  });

  it("explains a missing or broken file, a missing folder and wrong use", async () => {
    const dir = await project();
    await writeFile(join(dir, "half.json"), '{"format":');
    await expect(pagewell(dir, "import", "no.json")).rejects.toThrow(/There is no file/);
    await expect(pagewell(dir, "import", "half.json")).rejects.toThrow(/not a whole JSON file/);
    await writeFile(join(dir, "large.json"), "");
    await truncate(join(dir, "large.json"), 51 * 1024 ** 2);
    await expect(pagewell(dir, "import", "large.json")).rejects.toThrow(/larger than 50 MB/);
    await expect(pagewell(dir, "import", "--media", "none")).rejects.toThrow(/There is no folder/);
    await expect(pagewell(dir, "import")).rejects.toMatchObject({ code: 2 });
    await expect(pagewell(dir, "import", "a", "b")).rejects.toMatchObject({ code: 2 });
  });

  it("needs the owner account first, and platform node", async () => {
    const old = await oldSite();
    const p = await tempProject();
    removes.push(p.remove);
    await expect(pagewell(p.dir, "import", old.file)).rejects.toThrow(/setup-link/);
    const cloud = await tempProject('export default { platform: "cloudflare" };\n');
    removes.push(cloud.remove);
    await expect(pagewell(cloud.dir, "import", old.file)).rejects.toThrow(/platform "node"/);
  });
});
