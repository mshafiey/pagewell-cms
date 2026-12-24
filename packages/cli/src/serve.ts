import { join } from "node:path";
import { type NodeOptions, type NodeSite, startNode } from "@pagewell/adapter-node";
import { ASSETS_DIR } from "@pagewell/assets";
import type { LogSink } from "@pagewell/core/ports";
import { emailSenderFrom } from "@pagewell/server";
import { CliError } from "./config.js";
import type { Env, SiteSettings } from "./env.js";

/** What the caller of `dev` and `start` may choose besides the settings. */
export type ServeOptions = {
  port?: string;
  /** The built admin app's folder; `null` turns it off. Default: the installed `@pagewell/admin`. */
  adminDir?: string | null;
  /**
   * The site's shipped files (`ui.js`, `forms.js`, `favicon.svg`, `fonts/`, `samples/`); `null` turns
   * them off. Default: the project's `assets` folder over the installed `@pagewell/assets`.
   */
  assetsDir?: string | null;
};

/** The folders to serve files from, or none: the same files as `build` puts together in `public/`. */
function assetsDirOf(dir: string, option: string | null | undefined) {
  if (option !== undefined) return option ?? undefined;
  return [join(dir, "assets"), ASSETS_DIR];
}

const toStderr: LogSink = (_level, line) => process.stderr.write(`${line}\n`);

/** Serves the project in `dir`. `portHelp` follows "Port <n> is in use." */
export async function serveProject(
  dir: string,
  settings: SiteSettings,
  env: Env,
  options: ServeOptions,
  node: Pick<NodeOptions, "hostname" | "captcha" | "proxyHeader" | "server">,
  portHelp: string,
): Promise<NodeSite> {
  const assetsDir = assetsDirOf(dir, options.assetsDir);
  try {
    return await startNode(settings.config, {
      ...node,
      email: emailSenderFrom(env, toStderr),
      dataDir: settings.dataDir,
      port: settings.port,
      ...(assetsDir && { assetsDir }),
      ...(options.adminDir !== undefined && { adminDir: options.adminDir }),
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    throw new CliError(1, `Port ${settings.port} is in use. ${portHelp}`);
  }
}
