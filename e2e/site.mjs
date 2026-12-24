// Starts a real site on adapter-node with the built admin app, and a Chromium page.
// Needs `pnpm build` first, and a browser once: `pnpm exec playwright install chromium`.
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startNode } from "../packages/adapter-node/dist/index.js";
import { pages, settings } from "../packages/core/dist/db/index.js";
import { createDeps, createSetupLink, requestLoginLink } from "../packages/core/dist/index.js";

export const { chromium } = createRequire(import.meta.url)("playwright");

export const OWNER = {
  username: "owner",
  displayName: "Site Owner",
  password: "a long owner password for e2e",
};

/** A free local port: the admin origin must be known before the site starts. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
    probe.once("error", reject);
  });
}

/** A fresh site with an empty database, the browser, and helpers. Call `close()` after. `server`: options like its plugins; `node`: like `email`; `ownerEmail`: a setting of the site; `ownAdminAddress`: the admin is not on the website's address. */
export async function startSite(server = {}, { ownerEmail, sharedEmail, ownAdminAddress, ...node } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "pw-e2e-"));
  const port = await freePort();
  const siteOrigin = `http://localhost:${port}`;
  // Another host for the browser, the same program.
  const origin = ownAdminAddress ? `http://127.0.0.1:${port}` : siteOrigin;
  const config = {
    env: "local",
    adminOrigin: origin,
    ...(ownAdminAddress && { siteOrigin }),
    authSecret: "e2e-secret-0123456789-abcdefghijkl",
    ownerEmail,
    sharedEmail,
  };
  const site = await startNode(config, {
    dataDir: dir,
    port,
    hostname: "127.0.0.1",
    adminDir: join(import.meta.dirname, "../packages/admin/dist"),
    assetsDir: join(import.meta.dirname, "../packages/assets/site"),
    log: () => {},
    server,
    ...node,
  });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // A screen answers at once here: a missing one fails the test soon, not after half a minute.
  page.setDefaultTimeout(8000);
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
  const signedInOwner = async () => api("POST", "auth/setup", { token: (await setupLink()).token, ...OWNER });
  return {
    /** The admin's address; the website's too, unless `ownAdminAddress`. */
    origin,
    siteOrigin,
    site,
    page,
    api,
    /** The one-time setup link, as the command-line tool would print it. */
    setupLink: async () => (await setupLink()).url,
    /** The one-time sign-in link the site emails to this address. */
    async emailedLink(address) {
      let text = "";
      const outbox = {
        async send(message) {
          text = message.text;
          return true;
        },
      };
      await requestLoginLink(createDeps(site.platform, "e2e"), outbox, address, "login");
      return text.match(/https?:\S+/)[0];
    },
    /** The owner, signed in in the browser; the site is still empty. */
    signedInOwner,
    /** The owner, signed in in the browser, and a site with two languages, one of them right-to-left. */
    async signedInSite() {
      await signedInOwner();
      await api("POST", "site-setup", {
        name: "E2E site",
        locales: ["en", "fa"],
        type: "blog",
        samples: false,
      });
    },
    /** Draws the live pages with the starter theme instead of "under construction". */
    async useStarterTheme() {
      const { db } = createDeps(site.platform, "e2e");
      const set = { value: false };
      await db
        .insert(settings)
        .values({ key: "construction", updatedAt: "", ...set })
        .onConflictDoUpdate({ target: settings.key, set });
    },
    /** As a site that was set up before the setup made a front page. */
    async withoutFrontPage() {
      await createDeps(site.platform, "e2e").db.update(pages).set({ isHome: false });
    },
    async close() {
      await browser.close();
      await site.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** A 1000 × 600 JPEG drawn by the browser itself: a real photo file, wide enough for two copies. */
export async function browserJpeg(page) {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1000, 600);
    const ctx = canvas.getContext("2d");
    const fill = ctx.createLinearGradient(0, 0, 1000, 600);
    fill.addColorStop(0, "#c33");
    fill.addColorStop(1, "#36c");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 1000, 600);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `hsl(${i * 37} 60% 50%)`;
      ctx.fillRect((i * 97) % 1000, (i * 53) % 600, 30, 20);
    }
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return Buffer.from(bytes);
}
