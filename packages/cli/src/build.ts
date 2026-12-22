import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { installedAdminDir } from "@pagewell/adapter-node";
import { ASSETS_DIR } from "@pagewell/assets";
import { coreMigrations, type Migration, migrationScript } from "@pagewell/core/db";
import { checkPluginMigrations, checkSampleSlugs, createPluginRegistry } from "@pagewell/core/plugins";
import { SAMPLES } from "@pagewell/samples";
import { CliError, loadProjectConfig } from "./config.js";
import type { Out } from "./site.js";

/** Generated folders: `build` empties and writes them again every time. */
export const PUBLIC_DIR = "public";
export const MIGRATIONS_DIR = "migrations";

type Script = { file: string; migration: Migration; scope: string };

/**
 * The migration files, named so that a plain name sort (Wrangler's order) applies core first and
 * then each plugin, every scope in id order.
 */
function scriptsOf(plugins: ReturnType<typeof createPluginRegistry>): Script[] {
  const scripts = coreMigrations.map((m) => ({ file: `0-core.${m.id}.sql`, migration: m, scope: "core" }));
  for (const plugin of plugins) {
    checkPluginMigrations(plugin.id, plugin.migrations);
    for (const m of plugin.migrations)
      scripts.push({ file: `1-${plugin.id}.${m.id}.sql`, migration: m, scope: plugin.id });
  }
  return scripts;
}

// Marks `public/` as written by `build`; Wrangler never uploads this file.
const MARKER = ".assetsignore";
const MARKER_TEXT = "# Written by `pagewell build` on every build: do not edit this folder.\n";

/** `public/`: the page scripts and fonts, the project's own `assets/` over them, the admin app at `admin/`. */
function writePublic(dir: string): void {
  const target = join(dir, PUBLIC_DIR);
  if (existsSync(target) && readdirSync(target).length > 0 && !existsSync(join(target, MARKER))) {
    throw new CliError(
      1,
      `${PUBLIC_DIR}/ was not written by pagewell build. Move your files to assets/ first.`,
    );
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(ASSETS_DIR, target, { recursive: true });
  const own = join(dir, "assets");
  if (existsSync(own)) cpSync(own, target, { recursive: true });
  const admin = installedAdminDir();
  if (admin && existsSync(admin)) cpSync(admin, join(target, "admin"), { recursive: true });
  writeFileSync(join(target, MARKER), MARKER_TEXT);
}

/**
 * Writes a new migration file and keeps the ones already there: Wrangler applies each file name
 * once, and an applied file never changes (released migrations are immutable).
 */
async function writeMigrations(dir: string, scripts: readonly Script[]): Promise<number> {
  const target = join(dir, MIGRATIONS_DIR);
  mkdirSync(target, { recursive: true });
  const existing = new Set(readdirSync(target));
  let added = 0;
  for (const { file, migration, scope } of scripts) {
    if (existing.has(file)) continue;
    writeFileSync(join(target, file), await migrationScript(migration, scope));
    added += 1;
  }
  return added;
}

/**
 * `pagewell build`, for a site on Cloudflare: writes `public/` (uploaded as Workers static assets)
 * and the D1 migration files that `wrangler d1 migrations apply` runs before a deploy.
 */
export async function build(dir: string, out: Out): Promise<number> {
  const { config } = await loadProjectConfig(dir);
  if (config.platform !== "cloudflare") {
    throw new CliError(1, `build is for platform "cloudflare"; this project runs on "${config.platform}".`);
  }
  writePublic(dir);
  const plugins = createPluginRegistry(config.plugins);
  checkSampleSlugs(plugins, SAMPLES);
  const added = await writeMigrations(dir, scriptsOf(plugins));
  out(`Wrote ${PUBLIC_DIR}/ and ${MIGRATIONS_DIR}/ (${added} new migration files).`);
  return 0;
}
