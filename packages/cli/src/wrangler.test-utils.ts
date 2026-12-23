import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Gives the project in `dir` a "Wrangler" that is this script; `config` is what it reads as the Wrangler config. */
export async function fakeWrangler(dir: string, script: string, config: object = {}): Promise<void> {
  const root = join(dir, "node_modules/wrangler");
  await mkdir(join(root, "bin"), { recursive: true });
  await mkdir(join(root, "wrangler-dist"));
  await writeFile(join(root, "package.json"), '{ "main": "wrangler-dist/cli.js" }');
  await writeFile(join(root, "bin/wrangler.js"), script);
  await writeFile(join(root, "wrangler-dist/config.json"), JSON.stringify(config));
  await writeFile(
    join(root, "wrangler-dist/cli.js"),
    'exports.unstable_readConfig = () => require("./config.json");',
  );
}
