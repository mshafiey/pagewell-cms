import { mkdtemp, rm } from "node:fs/promises";
import type { IncomingMessage } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDeps, createSetupLink } from "@pagewell/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { clientIpOf, type NodeSite, startNode } from "./start.js";

// The browser's origin; the test connects to the free port directly.
const ADMIN_ORIGIN = "http://localhost:3000";
const OWNER = { username: "owner", password: "a long owner password for tests", displayName: "Owner" };
const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let dir: string;
let site: NodeSite;
let cookie = "";

/** A request to the running server as the admin in a browser sends it. */
async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { origin: ADMIN_ORIGIN, cookie };
  if (body !== undefined) headers["content-type"] = "application/json";
  return fetch(new URL(path, site.url), {
    method,
    headers,
    body: body === undefined ? null : JSON.stringify(body),
  });
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "pw-node-"));
  site = await startNode(
    { env: "local", adminOrigin: ADMIN_ORIGIN, authSecret: "smoke-test-secret-0123456789-abcdefgh" },
    // Port 0 picks a free port.
    { dataDir: dir, port: 0, hostname: "127.0.0.1", log: () => {} },
  );
});

afterAll(async () => {
  await site.close();
  await rm(dir, { recursive: true, force: true });
});

describe("startNode smoke run", () => {
  it("sets up the owner, publishes a post through the admin API and shows it on the site", async () => {
    const link = await createSetupLink(createDeps(site.platform, "smoke"));
    const setup = await call("POST", "/api/admin/auth/setup", { token: link?.token, ...OWNER });
    expect(setup.status).toBe(201);

    const signIn = await call("POST", "/api/admin/auth/login", {
      login: OWNER.username,
      password: OWNER.password,
      captchaToken: "any",
    });
    expect(signIn.status).toBe(200);
    cookie = (signIn.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookie).toMatch(/^pw_session=/);

    const named = await call("POST", "/api/admin/site-setup", {
      name: "Smoke site",
      locales: ["en"],
      type: "blog",
      samples: false,
    });
    expect(named.status).toBeLessThan(300);

    const translation = { locale: "en", title: "Hello from Node", slug: "hello-node", body: doc("Hi") };
    const made = await call("POST", "/api/admin/posts", { translations: [translation] });
    expect(made.status).toBe(201);
    const { id } = (await made.json()) as { id: string };
    expect((await fetch(new URL("/en/hello-node/", site.url))).status).toBe(404);

    const published = await call("POST", `/api/admin/posts/${id}/transition`, { to: "published" });
    expect(published.status).toBe(200);
    const page = await fetch(new URL("/en/hello-node/", site.url));
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Hello from Node");
  });

  it("serves the admin placeholder and answers health", async () => {
    expect((await fetch(new URL("/admin", site.url))).status).toBe(200);
    expect((await fetch(new URL("/api/admin/health", site.url))).status).toBe(200);
  });
});

describe("close", () => {
  it("cuts off a request that is still open after 5 seconds, then closes the database", async () => {
    const held = await mkdtemp(join(tmpdir(), "pw-node-held-"));
    const slow = await startNode(
      { env: "local", adminOrigin: ADMIN_ORIGIN, authSecret: "smoke-test-secret-0123456789-abcdefgh" },
      { dataDir: held, port: 0, hostname: "127.0.0.1", adminDir: null, log: () => {} },
    );
    const socket = connect(Number(new URL(slow.url).port), "127.0.0.1");
    socket.on("error", () => {});
    const cut = new Promise((resolve) => socket.once("close", resolve));
    // The server answers "100 Continue" when it has begun the request; the body never comes.
    socket.write(
      `POST /api/admin/auth/login HTTP/1.1\r\nhost: x\r\norigin: ${ADMIN_ORIGIN}\r\n` +
        "content-type: application/json\r\ncontent-length: 9\r\nexpect: 100-continue\r\n\r\n",
    );
    await new Promise((resolve) => socket.once("data", resolve));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      let closed = false;
      const closing = slow.close().then(() => {
        closed = true;
      });
      await vi.advanceTimersByTimeAsync(4900);
      expect(closed).toBe(false);
      await vi.advanceTimersByTimeAsync(100);
      await Promise.all([closing, cut]);
    } finally {
      vi.useRealTimers();
    }
    await expect(slow.platform.db.all("SELECT 1")).rejects.toThrow();
    await rm(held, { recursive: true, force: true });
  });
});

describe("clientIpOf", () => {
  const incoming = (remoteAddress: string | undefined, headers: Record<string, string> = {}) =>
    ({ socket: { remoteAddress }, headers }) as unknown as IncomingMessage;

  it("takes the socket address, IPv4 without its mapped prefix", () => {
    expect(clientIpOf(incoming("::ffff:192.0.2.7"))).toBe("192.0.2.7");
    expect(clientIpOf(incoming("2001:db8::1"))).toBe("2001:db8::1");
    expect(clientIpOf(incoming(undefined))).toBeUndefined();
  });

  it("takes the last entry of the trusted proxy header, and nothing when it is missing", () => {
    const forwarded = { "x-forwarded-for": "203.0.113.9, 198.51.100.4" };
    expect(clientIpOf(incoming("10.0.0.2", forwarded), "x-forwarded-for")).toBe("198.51.100.4");
    expect(clientIpOf(incoming("10.0.0.2"), "x-forwarded-for")).toBeUndefined();
    expect(
      clientIpOf(incoming("10.0.0.2", { "x-forwarded-for": "not-an-ip" }), "x-forwarded-for"),
    ).toBeUndefined();
  });
});
