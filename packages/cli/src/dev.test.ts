import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { dev } from "./dev.js";

let cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const step of cleanup.reverse()) await step();
  cleanup = [];
});

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, "localhost", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}

describe("dev", () => {
  it("serves the site on localhost and prints a setup link while there is no owner", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    const port = await freePort();
    const printed = lines();
    const site = await dev(dir, { PAGEWELL_SECRET: TEST_SECRET }, printed.out, {
      port: String(port),
      adminDir: null,
    });
    cleanup.push(() => site.close());
    expect(printed.all[0]).toBe("Pagewell is running.");
    expect(printed.text()).toContain(`Admin:  http://localhost:${port}/admin`);
    expect(printed.text()).toMatch(new RegExp(`localhost:${port}/admin/setup#token=\\S+`));
    const res = await fetch(`http://localhost:${port}/`);
    expect(res.status).toBeLessThan(500);
    expect(printed.text()).not.toContain("Assets are off");
  });

  it("lets the owner sign in after a restart without PAGEWELL_SECRET", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    const port = await freePort();
    const origin = `http://localhost:${port}`;
    const run = async (task: (printed: string) => Promise<Response>) => {
      const printed = lines();
      const site = await dev(dir, {}, printed.out, { port: String(port), adminDir: null });
      const res = await task(printed.text());
      await site.close();
      return res.status;
    };
    const post = (path: string, body: object) =>
      fetch(`${origin}/api/admin/auth/${path}`, {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const password = "a long owner password";
    const token = (printed: string) => /#token=(\S+)/.exec(printed)?.[1];
    const setup = { username: "owner", displayName: "Owner", password };
    expect(await run((out) => post("setup", { ...setup, token: token(out) }))).toBe(201);
    expect(await run(() => post("login", { login: "owner", password, captchaToken: "none" }))).toBe(200);
  });

  it("serves the page scripts and fonts of @pagewell/assets by default", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    const port = await freePort();
    const site = await dev(dir, { PAGEWELL_SECRET: TEST_SECRET }, lines().out, {
      port: String(port),
      adminDir: null,
    });
    cleanup.push(() => site.close());
    for (const path of ["/ui.js", "/forms.js", "/favicon.svg", "/fonts/inter.woff2"]) {
      expect((await fetch(`http://localhost:${port}${path}`)).status, path).toBe(200);
    }
  });

  it("says so when assets are turned off", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    const port = await freePort();
    const printed = lines();
    const site = await dev(dir, { PAGEWELL_SECRET: TEST_SECRET }, printed.out, {
      port: String(port),
      adminDir: null,
      assetsDir: null,
    });
    cleanup.push(() => site.close());
    expect(printed.text()).toContain("Assets are off");
  });

  it("serves the project's assets folder over the shipped files, like build", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    await mkdir(join(dir, "assets"));
    await writeFile(join(dir, "assets", "ui.js"), "export {};\n");
    const port = await freePort();
    const printed = lines();
    const site = await dev(dir, { PAGEWELL_SECRET: TEST_SECRET }, printed.out, {
      port: String(port),
      adminDir: null,
    });
    cleanup.push(() => site.close());
    expect(printed.text()).not.toContain("Assets are off");
    const res = await fetch(`http://localhost:${port}/ui.js`);
    expect(await res.text()).toBe("export {};\n");
    expect((await fetch(`http://localhost:${port}/fonts/inter.woff2`)).status).toBe(200);
  });

  it("says which port to try when the port is taken", async () => {
    const { dir, remove } = await tempProject();
    cleanup.push(remove);
    const port = await freePort();
    const busy = createServer().listen(port, "localhost");
    cleanup.push(() => new Promise((r) => busy.close(() => r())));
    await new Promise((r) => busy.once("listening", r));
    const run = dev(dir, { PAGEWELL_SECRET: TEST_SECRET }, lines().out, {
      port: String(port),
      adminDir: null,
    });
    await expect(run).rejects.toThrow(`Port ${port} is in use. Run: npm run dev -- --port ${port + 1}`);
  });
});
