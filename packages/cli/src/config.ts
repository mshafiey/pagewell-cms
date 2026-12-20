import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { PluginDefinition } from "@pagewell/core/plugins";
import { z } from "zod";
import { PLATFORMS, type ProjectConfig } from "./index.js";

/** Thrown for an error the person can fix; the message says how. `code` is the exit code. */
export class CliError extends Error {
  constructor(
    readonly code: 1 | 2,
    message: string,
  ) {
    super(message);
  }
}

/** The config file names, in the order they are looked for. Node runs `.ts` by stripping its types. */
export const CONFIG_FILES = ["pagewell.config.ts", "pagewell.config.js", "pagewell.config.mjs"] as const;

const isPlugin = (value: unknown): value is PluginDefinition =>
  typeof value === "object" && value !== null && typeof (value as { id?: unknown }).id === "string";

const ProjectConfigSchema = z
  .object({
    platform: z.enum(PLATFORMS),
    plugins: z.array(z.custom<PluginDefinition>(isPlugin, "Not a plugin made with definePlugin")).default([]),
  })
  .strict();

export type LoadedConfig = { file: string; config: Required<ProjectConfig> };

/** Loads and checks the project config in `dir`. Throws a `CliError` with the reason. */
export async function loadProjectConfig(dir: string): Promise<LoadedConfig> {
  const file = CONFIG_FILES.find((name) => existsSync(join(dir, name)));
  if (!file) throw new CliError(1, `No ${CONFIG_FILES[0]} here. Run this in a Pagewell project folder.`);
  let raw: unknown;
  try {
    raw = ((await import(pathToFileURL(join(dir, file)).href)) as { default?: unknown }).default;
  } catch (error) {
    throw new CliError(1, `${file} could not be loaded: ${(error as Error).message}`);
  }
  const parsed = ProjectConfigSchema.safeParse(raw);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new CliError(1, `${file}: ${where}${issue?.message ?? "invalid"}`);
  }
  return { file, config: parsed.data };
}
