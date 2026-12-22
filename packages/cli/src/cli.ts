import { parseArgs } from "node:util";
import { build } from "./build.js";
import { CliError } from "./config.js";
import { dev } from "./dev.js";
import { doctor } from "./doctor.js";
import { type Env, readEnv } from "./env.js";
import { importCommand } from "./import.js";
import type { Out } from "./site.js";
import { start } from "./start.js";
import { stopOnSignal } from "./stop.js";
import { jobsRun, migrate, resetOwner, setupLink } from "./tasks.js";

export const USAGE = `Usage: pagewell <command> [options]

Commands:
  dev [--port <n>]   Run the site, /admin and /mcp on this computer
  start [--port <n>] Run the site on a host, in production mode; settings from the environment only
  build              Cloudflare: write public/ and the D1 migration files before wrangler dev or deploy
  doctor [--json]    Check what a deploy needs: each setting is "set" or "missing", never its value
  migrate            Apply pending database migrations (core and plugins)
  jobs run           Run the background jobs once (for a host that schedules them itself)
  import [<export.json>] [--media <folder>]
                     Fill a new, empty site from an export file; with --media, copy its photos and files.
                     With --media alone: add files that are still missing
  setup-link         Print a new one-time link to make the owner account, while there is none
  reset-owner [--username <name>]
                     Print a one-time link to set a new owner password (needs access to the host)

Settings come from the environment and, except for start, the project's .env file: run doctor to see which.`;

const OPTIONS = {
  port: { type: "string" },
  json: { type: "boolean" },
  username: { type: "string" },
  media: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

export type Command = {
  name: string;
  port?: string;
  username?: string;
  json: boolean;
  /** `import`: the export file and the folder with its media files. */
  file?: string;
  media?: string;
};

/** Reads the arguments; throws a `CliError` (exit 2) on wrong use. */
export function parseCommand(argv: readonly string[]): Command | "help" {
  let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    parsed = parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true });
  } catch (error) {
    throw new CliError(2, `${(error as Error).message}\n\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (values.help || positionals.length === 0) return "help";
  // Only `import` takes a file; every other command is its words.
  const [first, file, ...more] = positionals;
  const isImport = first === "import" && more.length === 0;
  return {
    name: isImport ? "import" : positionals.join(" "),
    ...(isImport && file && { file }),
    ...(values.media && { media: values.media }),
    json: values.json ?? false,
    ...(values.port && { port: values.port }),
    ...(values.username && { username: values.username }),
  };
}

/** Runs one command in `dir`. Resolves to the exit code; `dev` and `start` resolve once the site is up. */
export async function run(
  argv: readonly string[],
  dir: string,
  out: Out,
  processEnv: Env = process.env,
): Promise<number> {
  const command = parseCommand(argv);
  if (command === "help") {
    out(USAGE);
    return 0;
  }
  const port = command.port ? { port: command.port } : {};
  if (command.name === "start") {
    stopOnSignal(await start(dir, processEnv, out, port), out);
    return 0;
  }
  const env = readEnv(dir, processEnv);
  switch (command.name) {
    case "dev":
      stopOnSignal(await dev(dir, env, out, port), out);
      return 0;
    case "build":
      return build(dir, out);
    case "doctor":
      return doctor(dir, env, out, { json: command.json });
    case "migrate":
      return migrate(dir, env, out);
    case "jobs run":
      return jobsRun(dir, env, out);
    case "import":
      return importCommand(dir, env, out, command);
    case "setup-link":
      return setupLink(dir, env, out);
    case "reset-owner":
      return resetOwner(dir, env, out, command.username);
    default:
      throw new CliError(2, `Unknown command "${command.name}".\n\n${USAGE}`);
  }
}
