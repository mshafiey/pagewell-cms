// Starts a real site on adapter-node with the built admin app, and a Chromium page.
// Needs `pnpm build` first. Playwright comes from the machine (NODE_PATH), not from this repo.
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startNode } from "../packages/adapter-node/dist/index.js";
import { createDeps, createSetupLink } from "../packages/core/dist/index.js";

const { chromium } = createRequire(import.meta.url)("playwright");

export const OWNER = {
  username: "owner",
  displayName: "Site Owner",
  password: "a long owner password for e2e",
};

/** A free local port: the admin origin must be known before the site starts. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
    probe.once("error", reject);
  });
}

/** A fresh site with an empty database, the browser, and helpers. Call `close()` after. */
export async function startSite() {
  const dir = await mkdtemp(join(tmpdir(), "pw-e2e-"));
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const config = { env: "local", adminOrigin: origin, authSecret: "e2e-secret-0123456789-abcdefghijkl" };
  const site = await startNode(config, {
    dataDir: dir,
    port,
    hostname: "127.0.0.1",
    adminDir: join(import.meta.dirname, "../packages/admin/dist"),
    log: () => {},
  });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const setupLink = async () => createSetupLink(createDeps(site.platform, "e2e"));
  /** The admin API with the browser's cookies, as the admin app calls it. Throws on an error answer. */
  const api = async (method, path, data) => {
    const res = await page.request.fetch(`${origin}/api/admin/${path}`, {
      method,
      data,
      headers: { origin },
    });
    if (!res.ok()) throw new Error(`${method} ${path}: ${res.status()} ${await res.text()}`);
    return res.status() === 204 ? null : res.json();
  };
  return {
    origin,
    site,
    page,
    api,
    /** The one-time setup link, as the command-line tool would print it. */
    setupLink: async () => (await setupLink()).url,
    /** The owner, signed in in the browser, and a site with two languages, one of them right-to-left. */
    async signedInSite() {
      await api("POST", "auth/setup", { token: (await setupLink()).token, ...OWNER });
      await api("POST", "site-setup", {
        name: "E2E site",
        locales: ["en", "fa"],
        type: "blog",
        samples: false,
      });
    },
    async close() {
      await browser.close();
      await site.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
