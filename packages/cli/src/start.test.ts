import { writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import type { NodeSite } from "@pagewell/adapter-node";
import { createDeps, createSetupLink } from "@pagewell/core";
import { TURNSTILE_ORIGIN } from "@pagewell/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import type { Env } from "./env.js";
import { start } from "./start.js";

const ORIGIN = "https://site.example";
const TURNSTILE_SECRET = "test-only-turnstile-secret";
const READY = {
  PAGEWELL_SECRET: TEST_SECRET,
  PUBLIC_URL: ORIGIN,
  TURNSTILE_SITE_KEY: "test-site-key",
  TURNSTILE_SECRET_KEY: TURNSTILE_SECRET,
  PAGEWELL_PROXY_HEADER: "none",
};
const SOLVED = "solved-turnstile-token";
const OWNER = { username: "owner", displayName: "Owner", password: "a long owner password for tests" };

let cleanup: Array<() => Promise<unknown>> = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const step of cleanup.reverse()) await step();
  cleanup = [];
});

async function project(config?: string) {
  const { dir, remove } = await tempProject(config);
  cleanup.push(remove);
  return dir;
}

const freePort = () =>
  new Promise<string>((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(String(port)));
    });
  });

async function started(env: Env = {}, dir?: string) {
  const printed = lines();
  const port = await freePort();
  const options = { port, adminDir: null };
  const site = await start(dir ?? (await project()), { ...READY, ...env }, printed.out, options);
  cleanup.push(() => site.close());
  return { site, printed, base: site.url };
}

/** Cloudflare's answer is faked; every other request goes to the real fetch. */
function fakeSiteverify(): void {
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).startsWith(TURNSTILE_ORIGIN)) return realFetch(input, init);
    const form = init?.body as FormData;
    const success = form.get("response") === SOLVED && form.get("secret") === TURNSTILE_SECRET;
    return Response.json({ success, hostname: "site.example" });
  });
}

const post = (base: string, path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}/api/admin/auth/${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

async function makeOwner(site: NodeSite, base: string, headers?: Record<string, string>) {
  const link = await createSetupLink(createDeps(site.platform, "test"));
  expect((await post(base, "setup", { token: link?.token, ...OWNER }, headers)).status).toBe(201);
}

describe("start", () => {
  it("names every missing setting, prints no value and does not read .env", async () => {
    const dir = await project();
    await writeFile(join(dir, ".env"), `PAGEWELL_SECRET=${TEST_SECRET}\n`);
    const run = start(dir, { PUBLIC_URL: ORIGIN, TURNSTILE_SITE_KEY: " " }, lines().out);
    await expect(run).rejects.toMatchObject({
      code: 1,
      message:
        "Missing PAGEWELL_SECRET, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY, PAGEWELL_PROXY_HEADER. Set them on the host: start does not read .env.\n" +
        "PAGEWELL_PROXY_HEADER is the header your reverse proxy sets to the visitor's address, like x-forwarded-for, or none when visitors connect directly.",
    });
  });

  it("refuses a weak secret and an address it cannot use, without printing them", async () => {
    const dir = await project();
    const refusal = (env: Env) =>
      start(dir, { ...READY, ...env }, lines().out).then(
        () => "started",
        (error: Error) => error.message,
      );
    expect(await refusal({ PAGEWELL_PROXY_HEADER: "x forwarded:for" })).toMatch(/^Not a header name/);
    const weak = await refusal({ PAGEWELL_SECRET: "short-secret" });
    expect(weak).toMatch(/PAGEWELL_SECRET cannot be used/);
    expect(weak).not.toContain("short-secret");
    expect(await refusal({ PUBLIC_URL: "http://site.example" })).toMatch(/must be https/);
    expect(await refusal({ PUBLIC_URL: "https://site.example/blog" })).toMatch(
      /must be addresses with no path/,
    );
    expect(await refusal({ PUBLIC_URL: "site.example" })).toMatch(/must be addresses with no path/);
    expect(await refusal({ ADMIN_URL: "https://site.example/admin" })).toMatch(
      /must be addresses with no path/,
    );
    expect(await refusal({ ADMIN_URL: "http://admin.example" })).toMatch(/must be https/);
  });

  it("refuses a project that runs on Cloudflare", async () => {
    const dir = await project('export default { platform: "cloudflare" };\n');
    await expect(start(dir, READY, lines().out)).rejects.toThrow('this project runs on "cloudflare"');
  });

  it("runs in production whatever NODE_ENV says, and prints no setup link and no secret", async () => {
    const { site, printed } = await started({ NODE_ENV: "development" });
    expect(site.platform.config).toMatchObject({ env: "production", adminOrigin: ORIGIN });
    expect(printed.text()).toContain("run: NODE_ENV=production npx pagewell setup-link");
    expect(printed.text()).toContain("the same settings as start");
    expect(printed.text()).not.toContain("token=");
    for (const secret of [TEST_SECRET, TURNSTILE_SECRET]) expect(printed.text()).not.toContain(secret);
  });

  it("lets a person sign in only with a solved bot check", async () => {
    fakeSiteverify();
    const { site, base } = await started();
    await makeOwner(site, base);
    const config = await fetch(`${base}/api/admin/auth/login-config`);
    expect(await config.json()).toEqual({ captchaSiteKey: "test-site-key", email: false, setupEmail: false });
    const login = { login: OWNER.username, password: OWNER.password };
    expect((await post(base, "login", { ...login, captchaToken: "none" })).status).toBe(400);
    const signedIn = await post(base, "login", { ...login, captchaToken: SOLVED });
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers.get("set-cookie")).toContain("__Host-pw_session=");
  });

  it("offers email links once an email provider and the owner's address are set", async () => {
    const { base, printed } = await started({
      RESEND_API_KEY: "test-only-resend-key",
      EMAIL_FROM: "Site <no-reply@site.example>",
      OWNER_EMAIL: "owner@site.example",
    });
    const config = await fetch(`${base}/api/admin/auth/login-config`);
    expect(await config.json()).toMatchObject({ email: true, setupEmail: true });
    expect(printed.text()).not.toContain("test-only-resend-key");
  });

  it("listens on this machine only, or on the address in HOST, and prints it", async () => {
    const own = await started();
    expect(own.printed.all[0]).toMatch(/It listens on http:\/\/127\.0\.0\.1:\d+$/);
    const open = await started({ HOST: "0.0.0.0" });
    expect(open.printed.all[0]).toMatch(/It listens on http:\/\/0\.0\.0\.0:\d+$/);
  });

  it("counts sign-ins per address in the proxy's header, so a stranger's wrong ones do not lock the owner out", async () => {
    fakeSiteverify();
    const { site, base } = await started({ PAGEWELL_PROXY_HEADER: "X-Real-IP" });
    await makeOwner(site, base, { "x-real-ip": "192.0.2.1" });
    const signIn = async (login: string, ip: string) =>
      (
        await post(
          base,
          "login",
          { login, password: OWNER.password, captchaToken: SOLVED },
          { "x-real-ip": ip },
        )
      ).status;
    let status = 0;
    for (let i = 0; i < 40 && status !== 429; i++) status = await signIn(`nobody-${i}`, "203.0.113.9");
    expect(status).toBe(429);
    expect(await signIn(OWNER.username, "192.0.2.1")).toBe(200);
  });

  it("applies the pending migrations of the core and the plugins before it listens", async () => {
    const dir = await project(`export default { platform: "node", plugins: [{
      id: "notes", version: "1.0.0", requires: "^0.1.0", plan: "free", permissions: [],
      about: { name: "Notes", what: "Notes.", adds: "a table.", icon: "grid" },
      migrations: [{ id: "0001_notes", sql: "CREATE TABLE notes_rows (id TEXT PRIMARY KEY);" }],
      setup() {},
    }] };\n`);
    const { site } = await started({}, dir);
    const applied = await site.platform.db.all<{ scope: string }>("SELECT DISTINCT scope FROM pw_migrations");
    expect(applied.map((row) => row.scope).sort()).toEqual(["core", "notes"]);
  });

  it("says which setting to change when the port is taken", async () => {
    const { site } = await started();
    const port = new URL(site.url).port;
    const run = start(await project(), { ...READY, PORT: port }, lines().out, { adminDir: null });
    await expect(run).rejects.toThrow(`Port ${port} is in use. Set PORT to a free one.`);
  });
});
