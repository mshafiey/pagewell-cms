import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

const ROOT = join(import.meta.dirname, "..");
const PLATFORMS = ["node", "cloudflare"] as const;
type Platform = (typeof PLATFORMS)[number];
/** The npm packages each platform needs; all `@pagewell/*` versions move together. */
const PACKAGES: Record<Platform, string[]> = {
  node: ["@pagewell/cli", "@pagewell/adapter-node"],
  cloudflare: ["@pagewell/cli", "@pagewell/adapter-cloudflare"],
};
/** Wrangler runs `dev` and `deploy` on Cloudflare; it is a tool of the project, not of the site. */
const WRANGLER = "^4.176.0";

export const USAGE = `Usage: npm create pagewell@latest <folder> [-- --platform node] [--no-install]

  --platform <name>  Where the site runs: node or cloudflare. Default: node
  --no-install       Do not run the package manager
  --help, --version`;

/** A message for the person and the exit code: 1 could not do it, 2 wrong use. */
export class CreateError extends Error {
  constructor(
    readonly code: 1 | 2,
    message: string,
  ) {
    super(message);
  }
}

const OPTIONS = {
  platform: { type: "string" },
  install: { type: "boolean", default: true },
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
} as const;

export type CreateOptions = { folder: string; platform: Platform; install: boolean };

/** Reads the arguments, or "help" / "version". Throws a `CreateError` (exit 2) on wrong use. */
export function parseCreateArgs(argv: readonly string[]): CreateOptions | "help" | "version" {
  let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    parsed = parseArgs({ args: [...argv], options: OPTIONS, allowPositionals: true, allowNegative: true });
  } catch (error) {
    throw new CreateError(2, `${(error as Error).message}\n${USAGE}`);
  }
  const { values, positionals } = parsed;
  if (values.help) return "help";
  if (values.version) return "version";
  const [folder, ...extra] = positionals;
  if (!folder) throw new CreateError(2, `Name the folder for the new site.\n${USAGE}`);
  if (extra.length > 0) throw new CreateError(2, `One folder only, got: ${positionals.join(" ")}\n${USAGE}`);
  const platform = values.platform ?? "node";
  if (!(PLATFORMS as readonly string[]).includes(platform)) {
    throw new CreateError(2, `Unknown platform "${platform}". Use: ${PLATFORMS.join(", ")}.`);
  }
  return { folder, platform: platform as Platform, install: values.install };
}

export const ownVersion = (): string =>
  (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string }).version;

function checkTarget(folder: string): { target: string; name: string } {
  const target = resolve(folder);
  const name = basename(target);
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) {
    throw new CreateError(
      1,
      `"${name}" cannot be a package name. Use lowercase letters, digits, "-", "." or "_".`,
    );
  }
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new CreateError(1, `${folder} is not empty. Choose a new folder. Nothing was written.`);
  }
  return { target, name };
}

// `_gitignore` -> `.gitignore`: npm drops or renames some dotfiles when it packs a package.
const outName = (file: string) => (file.startsWith("_") ? `.${file.slice(1)}` : file);

function copyTemplate(from: string, to: string, vars: Record<string, string>): number {
  mkdirSync(to, { recursive: true });
  let count = 0;
  for (const file of readdirSync(from)) {
    const src = join(from, file);
    const dest = join(to, outName(file));
    if (statSync(src).isDirectory()) {
      count += copyTemplate(src, dest, vars);
      continue;
    }
    const text = readFileSync(src, "utf8").replace(/\{\{(\w+)\}\}/g, (all, key: string) => vars[key] ?? all);
    writeFileSync(dest, text);
    count += 1;
  }
  return count;
}

const SCRIPTS: Record<Platform, Record<string, string>> = {
  node: {
    dev: "pagewell dev",
    start: "pagewell start",
    doctor: "pagewell doctor",
    migrate: "pagewell migrate",
  },
  cloudflare: {
    build: "pagewell build",
    dev: "pagewell build && wrangler d1 migrations apply DB --local && wrangler dev --host localhost:8787",
    deploy: "pagewell build && wrangler d1 migrations apply DB --remote && wrangler deploy",
  },
};

function packageJson(name: string, platform: Platform, version: string): string {
  const dependencies = Object.fromEntries(PACKAGES[platform].map((pkg) => [pkg, `^${version}`]));
  const pkg = {
    name,
    private: true,
    type: "module",
    engines: { node: ">=22.18" },
    scripts: SCRIPTS[platform],
    dependencies,
    ...(platform === "cloudflare" && { devDependencies: { wrangler: WRANGLER } }),
  };
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/** The local secrets file: `.env` for `pagewell dev`, `.dev.vars` for `wrangler dev`. */
function localSecrets(platform: Platform, secret: string): { file: string; text: string } {
  const head = "# This computer only. Never commit or share.\n";
  if (platform === "node") return { file: ".env", text: `${head}PAGEWELL_SECRET=${secret}\n` };
  return { file: ".dev.vars", text: `${head}PAGEWELL_SECRET=${secret}\nPUBLIC_URL=http://localhost:8787\n` };
}

/** The package manager that ran `create` (npm, pnpm, yarn or bun), from npm's user agent. */
export function packageManager(userAgent = process.env.npm_config_user_agent ?? ""): string {
  const name = userAgent.split("/")[0] ?? "";
  return ["pnpm", "yarn", "bun"].includes(name) ? name : "npm";
}

/** Writes the project; returns the number of files. Never prints the local secret. */
export function writeProject(
  options: CreateOptions,
  version = ownVersion(),
): { target: string; files: number } {
  const { target, name } = checkTarget(options.folder);
  const files = copyTemplate(join(ROOT, "templates", options.platform), target, {
    name,
    platform: options.platform,
  });
  writeFileSync(join(target, "package.json"), packageJson(name, options.platform, version));
  // One random secret for this computer only, so sign-ins last across restarts of `npm run dev`.
  const secret = randomBytes(32).toString("base64url");
  const local = localSecrets(options.platform, secret);
  writeFileSync(join(target, local.file), local.text, { mode: 0o600 });
  return { target, files: files + 2 };
}

/** Runs `create`: writes, installs, prints the next steps. Resolves to the exit code. */
export function create(argv: readonly string[], out: (line: string) => void): number {
  const parsed = parseCreateArgs(argv);
  if (parsed === "help" || parsed === "version") {
    out(parsed === "help" ? USAGE : ownVersion());
    return 0;
  }
  const { target, files } = writeProject(parsed);
  const folder = relative(process.cwd(), target) || ".";
  out(`Made ${basename(target)} for ${parsed.platform}: ${files} files.`);
  const pm = packageManager();
  let installed = false;
  if (parsed.install) {
    out(`Running ${pm} install...`);
    const result = spawnSync(pm, ["install"], {
      cwd: target,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    installed = result.status === 0;
    if (!installed) out(`${pm} install failed. Run it again in ${folder}.`);
  }
  out("");
  out("Next:");
  if (folder !== ".") out(`  cd ${folder}`);
  if (!installed) out(`  ${pm} install`);
  if (parsed.platform === "node") {
    out(
      `  ${pm} run dev      the site on http://localhost:3000 and a one-time link to make the owner account`,
    );
    out("Before a deploy: npx pagewell doctor, and see README.md for the settings.");
  } else {
    out(`  ${pm} run dev      the site on http://localhost:8787 with a local D1 database`);
    out("Before a deploy: see README.md for the Cloudflare resources and secrets.");
  }
  out("AI agents: AGENTS.md holds the rules for this project.");
  return parsed.install && !installed ? 1 : 0;
}
