// Fails when a package's built JavaScript grows past its gzip budget.
// The budget lives in each package.json as `pagewell.gzipBudget` (bytes); run after `pnpm build`.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

/** @param {string} dir */
function gzipSizeOfJs(dir) {
  let total = 0;
  for (const file of readdirSync(dir, { recursive: true, encoding: "utf8" })) {
    if (file.endsWith(".js") && !file.includes(".test.") && !file.includes(".test-utils.")) {
      total += gzipSync(readFileSync(join(dir, file))).length;
    }
  }
  return total;
}

let failed = false;
for (const root of ["packages", "plugins"]) {
  let names = [];
  try {
    names = readdirSync(root);
  } catch {
    continue;
  }
  for (const name of names) {
    const dir = join(root, name);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const budget = pkg.pagewell?.gzipBudget;
    if (typeof budget !== "number") {
      console.error(`${pkg.name}: no pagewell.gzipBudget in package.json`);
      failed = true;
      continue;
    }
    const dist = join(dir, "dist");
    if (!existsSync(dist)) {
      console.error(`${pkg.name}: no dist folder, run pnpm build first`);
      failed = true;
      continue;
    }
    const size = gzipSizeOfJs(dist);
    const ok = size <= budget;
    console.log(`${ok ? "ok  " : "FAIL"} ${pkg.name}: ${size} / ${budget} bytes gzip`);
    failed ||= !ok;
  }
}
process.exit(failed ? 1 : 0);
