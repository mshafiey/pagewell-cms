import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { CliError } from "./config.js";

/** `remote`: the owner's Cloudflare account. `local`: the copy on this computer that `wrangler dev` uses. */
export type Target = "local" | "remote";

export type Wrangler = {
  target: Target;
  /** Runs one command on the target and returns what it printed; a failure is a `CliError` with its reason. */
  run(...args: string[]): Promise<string>;
  /** The rows of one `SELECT`. */
  query<Row>(sql: string): Promise<Row[]>;
  /** The project's Wrangler config. */
  config(): Promise<WranglerConfig>;
};

/** The parts of the config used here: Wrangler belongs to the project, so its types are not at hand. */
export type WranglerConfig = {
  name?: string;
  r2_buckets: { binding: string; bucket_name?: string }[];
  vars: Record<string, unknown>;
  dev: { port?: number };
};
type WranglerModule = {
  unstable_readConfig(
    args: { config: string | undefined },
    options: { hideWarnings: boolean },
  ): WranglerConfig;
};

/** In the order Wrangler looks for them. */
const CONFIG_FILES = ["wrangler.json", "wrangler.jsonc", "wrangler.toml"];
/** The answer with every row of a large media library stays below this. */
const MAX_OUTPUT_BYTES = 256 * 1024 ** 2;

/** The text of a JSON string; none when it is broken. */
function textOf(json: string): string | undefined {
  try {
    return JSON.parse(json) as string;
  } catch {
    return undefined;
  }
}

/** Why Wrangler stopped: the error of its JSON answer, else its first error line. Never the SQL. */
function reasonOf(stdout: string, stderr: string): string {
  const text = stripVTControlCharacters(`${stdout}\n${stderr}`);
  const json = /"text": ("(?:[^"\\]|\\.)*")/.exec(text)?.[1];
  const line = json ? textOf(json) : /\[ERROR\] (.+)/.exec(text)?.[1];
  return (line ?? "it gave no reason").replace(/\p{Cc}+/gu, " ").slice(0, 300);
}

/** The project's own Wrangler, started without a shell: every argument arrives as it is. */
export function projectWrangler(dir: string, target: Target): Wrangler {
  const { resolve } = createRequire(join(dir, "package.json"));
  let root: string;
  try {
    root = dirname(resolve("wrangler/package.json"));
  } catch {
    throw new CliError(1, "Wrangler is not installed in this project. Run: npm install");
  }
  // Wrangler keeps a log file of all it prints: people's names and email addresses must not stay there.
  const env = { ...process.env, WRANGLER_WRITE_LOGS: "false" };
  const options = { cwd: dir, env, maxBuffer: MAX_OUTPUT_BYTES };
  const run = (...args: string[]) =>
    new Promise<string>((done, fail) => {
      const argv = [join(root, "bin/wrangler.js"), ...args, `--${target}`];
      execFile(process.execPath, argv, options, (error, stdout, stderr) => {
        if (!error) return done(stdout);
        fail(new CliError(1, `wrangler ${args.slice(0, 3).join(" ")} failed: ${reasonOf(stdout, stderr)}`));
      });
    });
  return {
    target,
    run,
    async query<Row>(sql: string) {
      const answer = await run("d1", "execute", "DB", "--json", "--command", sql);
      return (JSON.parse(answer) as [{ results: Row[] }])[0].results;
    },
    async config() {
      const config = CONFIG_FILES.map((name) => join(dir, name)).find((path) => existsSync(path));
      const module = await import(pathToFileURL(resolve("wrangler")).href);
      return (module as WranglerModule).unstable_readConfig({ config }, { hideWarnings: true });
    },
  };
}
