// The free-plan bundle budget: bundles a Pagewell Worker with `wrangler deploy --dry-run` (nothing is
// deployed, no account needed) and fails above 2.5 MB gzip. The free plan allows 3 MB; the rest is
// headroom. Run after `pnpm build`: the Worker imports the built packages.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

export const WORKER_BUDGET_BYTES = 2.5 * 1024 * 1024;

/** Gzip size of every file Wrangler would upload; source maps do not count toward the limit. */
export function gzipSizeOfDir(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || entry.name.endsWith(".map")) continue;
    total += gzipSync(readFileSync(join(entry.parentPath, entry.name))).length;
  }
  return total;
}

function bundle(outdir) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const wrangler = join(
    dirname(createRequire(join(root, "package.json")).resolve("wrangler/package.json")),
    "bin",
    "wrangler.js",
  );
  execFileSync(
    process.execPath,
    [wrangler, "deploy", "--dry-run", "--outdir", outdir, "--config", "budget/wrangler.jsonc"],
    {
      cwd: root,
      env: { ...process.env, NODE_OPTIONS: "", WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const outdir = mkdtempSync(join(tmpdir(), "pagewell-budget-"));
  try {
    bundle(outdir);
    const bytes = gzipSizeOfDir(outdir);
    const ok = bytes <= WORKER_BUDGET_BYTES;
    const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
    console.log(
      `budget: ${ok ? "ok  " : "FAIL"} Worker ${mb(bytes)} / ${mb(WORKER_BUDGET_BYTES)} gzip (${bytes} bytes)`,
    );
    process.exitCode = ok ? 0 : 1;
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
}
