import { mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.js";
import { tempProject } from "./cli.test-utils.js";
import { projectWrangler } from "./wrangler.js";

// The real Wrangler on its local D1, R2 and KV: nothing here reaches Cloudflare.
process.env.WRANGLER_SEND_METRICS = "false";
const WRANGLER = dirname(createRequire(import.meta.url).resolve("wrangler/package.json"));
const TEMPLATE = fileURLToPath(
  new URL("../../create-pagewell/templates/cloudflare/wrangler.jsonc", import.meta.url),
);

/** Every Wrangler command starts a process of its own. */
export const SLOW = 120_000;

/** A project with the config of the Cloudflare template and its own Wrangler; `migrate` makes the tables in its local database. */
export async function cloudProject() {
  const { dir, remove } = await tempProject('export default { platform: "cloudflare" };\n');
  const config = await readFile(TEMPLATE, "utf8");
  await writeFile(join(dir, "wrangler.jsonc"), config.replaceAll("{{name}}", "site"));
  await mkdir(join(dir, "node_modules"));
  await symlink(await realpath(WRANGLER), join(dir, "node_modules/wrangler"), "dir");
  const wrangler = projectWrangler(dir, "local");
  const migrate = async () => {
    await build(dir, () => {});
    await wrangler.run("d1", "migrations", "apply", "DB");
  };
  return { dir, remove, wrangler, migrate };
}
export type CloudProject = Awaited<ReturnType<typeof cloudProject>>;
