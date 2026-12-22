import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium, freePort } from "./site.mjs";

const BIN = join(import.meta.dirname, "../packages/cli/dist/bin.js");
const TURNSTILE = "https://challenges.cloudflare.com/**";

let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "pw-start-"));
  await writeFile(join(dir, "pagewell.config.ts"), 'export default { platform: "node" };\n');
});
after(() => rm(dir, { recursive: true, force: true }));

/** Runs `pagewell start` in the project as a host does, with these settings besides the PATH. */
function pagewellStart(settings) {
  const child = spawn(process.execPath, [BIN, "start"], {
    cwd: dir,
    env: { PATH: process.env.PATH, ...settings },
  });
  const run = { child, output: "", exit: once(child, "exit") };
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (text) => (run.output += text));
  return run;
}

async function untilRunning(run) {
  const running = async () => {
    while (!run.output.includes("Pagewell is running")) await once(run.child.stdout, "data");
  };
  const stopped = run.exit.then(() => assert.fail(`it stopped: ${run.output}`));
  await Promise.race([running(), stopped]);
}

test("a host without the settings gets their names and exit code 1", async () => {
  const run = pagewellStart({});
  assert.deepEqual(await run.exit, [1, null]);
  assert.match(
    run.output,
    /^Missing PAGEWELL_SECRET, PUBLIC_URL, TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY, PAGEWELL_PROXY_HEADER\./,
  );
});

test("the built site runs in production: sign-in shows the bot check, and SIGTERM stops it cleanly", async () => {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const run = pagewellStart({
    PORT: String(port),
    PUBLIC_URL: origin,
    PAGEWELL_SECRET: "e2e-secret-0123456789-abcdefghijkl",
    TURNSTILE_SITE_KEY: "e2e-site-key",
    TURNSTILE_SECRET_KEY: "e2e-turnstile-secret",
    PAGEWELL_PROXY_HEADER: "none",
  });
  const browser = await chromium.launch();
  try {
    await untilRunning(run);
    const page = await browser.newPage();
    const errors = [];
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    // Cloudflare's script is a stand-in: the page must be allowed to load it and must draw its widget.
    await page.route(TURNSTILE, (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: `window.turnstile = { render(el, options) { document.title = options.sitekey; return "1"; },
          reset() {}, remove() {} };`,
      }),
    );
    await page.goto(`${origin}/admin/`);
    await page.waitForFunction(() => document.title === "e2e-site-key");
    assert.deepEqual(
      errors.filter((text) => text.includes("Content Security Policy")),
      [],
    );
  } finally {
    await browser.close();
    run.child.kill("SIGTERM");
  }
  assert.deepEqual(await run.exit, [0, null]);
});
