import { parseArgs } from "node:util";
import { build } from "./build.js";
import { cloudflareSetup } from "./cloudflare-setup.js";
import { CliError } from "./config.js";
import { dev } from "./dev.js";
import { doctor } from "./doctor.js";
import { type Env, readEnv } from "./env.js";
import { importCommand } from "./import.js";
import { resetOwner, setupLink } from "./owner-links.js";
import type { Out } from "./site.js";
import { siteCommand } from "./sites.js";
import { start } from "./start.js";
import { stopOnSignal } from "./stop.js";
import { jobsRun, migrate } from "./tasks.js";
import type { Target } from "./wrangler.js";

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
                     Print a one-time link to set a new owner password (needs access to the host).
                     Cloudflare: both take --remote (your live site) or --local (the copy on this computer)
  site add <name> [--domain <domain>] [--region <region>]
                     Cloudflare: put one more site of this repo online, through GitHub Actions
  site domain <name> <domain>
                     Give a site its own domain, one of its Cloudflare account
  site list          The sites of this repo
  site deploy <name> Put the newest version online for one site; --all: for every site, one by one
  site login <name>  A one-time link to make the owner account of a site that has none
  cloudflare-setup --secrets-file <path> [--site <name>] [--domain <domain>] [--region <region>]
                     Only for the GitHub workflow "go live": make what is missing in the Cloudflare account

Settings come from the environment and, except for start, the project's .env file: run doctor to see which.`;

const OPTIONS = {
  port: { type: "string" },
  json: { type: "boolean" },
  username: { type: "string" },
  media: { type: "string" },
  "secrets-file": { type: "string" },
  site: { type: "string" },
  domain: { type: "string" },
  region: { type: "string" },
  all: { type: "boolean" },
  local: { type: "boolean" },
  remote: { type: "boolean" },
  help: { type: "boolean", short: "h" },
} as const;

const LINK_COMMANDS = ["setup-link", "reset-owner"];

export type Command = {
  name: string;
  port?: string;
  username?: string;
  json: boolean;
  /** `import`: the export file and the folder with its media files. */
  file?: string;
  media?: string;
  /** `setup-link` and `reset-owner` on Cloudflare: the site the link is for. */
  target?: Target;
  /** `cloudflare-setup`: where the Worker's secrets go for `wrangler deploy --secrets-file`. */
  secretsFile?: string;
  /** `cloudflare-setup` and `site`: which of the repo's sites; without it the only one. */
  site?: string;
  /** `cloudflare-setup` and `site`: the site's own domain. */
  domain?: string;
  /** `cloudflare-setup` and `site add`: where the new database and photos are kept. */
  region?: string;
  /** `site`: add, domain, list, deploy or login; `all` deploys every site. */
  action?: string;
  all?: boolean;
};

/** The site that `--local` or `--remote` names. Any other command would quietly work on this computer. */
function targetOf(flags: { local?: boolean; remote?: boolean }, command: string): Target | undefined {
  if (!flags.local && !flags.remote) return undefined;
  if (flags.local && flags.remote) throw new CliError(2, "Use --local or --remote, not both.");
  if (!LINK_COMMANDS.includes(command))
    throw new CliError(2, "--local and --remote are for setup-link and reset-owner only.");
  return flags.local ? "local" : "remote";
}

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
  if (positionals[0] === "site") {
    const [, action, site, ...words] = positionals;
    // `site domain` takes the domain as a word, `site add` as a flag.
    const domain = action === "domain" ? words.shift() : values.domain;
    if (words.length > 0) throw new CliError(2, `Too many words: ${words.join(" ")}`);
    return {
      ...{ name: "site", json: false, all: values.all ?? false },
      ...(action && { action }),
      ...(site && { site }),
      ...(domain && { domain }),
      ...(values.region && { region: values.region }),
    };
  }
  // Only `import` takes a file; every other command is its words.
  const [first, file, ...more] = positionals;
  const target = targetOf(values, positionals.join(" "));
  const isImport = first === "import" && more.length === 0;
  return {
    name: isImport ? "import" : positionals.join(" "),
    ...(isImport && file && { file }),
    ...(values.media && { media: values.media }),
    ...(target && { target }),
    ...(values["secrets-file"] && { secretsFile: values["secrets-file"] }),
    ...(values.site && { site: values.site }),
    ...(values.domain && { domain: values.domain }),
    ...(values.region && { region: values.region }),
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
    case "cloudflare-setup":
      return cloudflareSetup(dir, processEnv, out, command);
    case "site":
      return siteCommand(dir, out, command);
    case "doctor":
      return doctor(dir, env, out, { json: command.json });
    case "migrate":
      return migrate(dir, env, out);
    case "jobs run":
      return jobsRun(dir, env, out);
    case "import":
      return importCommand(dir, env, out, command);
    case "setup-link":
      return setupLink(dir, env, out, command.target);
    case "reset-owner":
      return resetOwner(dir, env, out, command);
    default:
      throw new CliError(2, `Unknown command "${command.name}".\n\n${USAGE}`);
  }
}
