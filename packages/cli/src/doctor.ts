import { CliError, loadProjectConfig } from "./config.js";
import { ENV_VARS, type Env, isSet } from "./env.js";
import type { Out } from "./site.js";

/** The oldest Node that runs `pagewell.config.ts` without a flag. */
export const MIN_NODE = [22, 18] as const;

export type Check = { name: string; state: "ok" | "set" | "missing"; required: boolean; about: string };

function nodeCheck(version: string): Check {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  const ok = major > MIN_NODE[0] || (major === MIN_NODE[0] && minor >= MIN_NODE[1]);
  return {
    name: `Node ${version}`,
    state: ok ? "ok" : "missing",
    required: true,
    about: `needs ${MIN_NODE.join(".")}+`,
  };
}

async function configCheck(dir: string): Promise<Check> {
  try {
    const { file, config } = await loadProjectConfig(dir);
    return { name: file, state: "ok", required: true, about: `platform: ${config.platform}` };
  } catch (error) {
    if (!(error instanceof CliError)) throw error;
    return { name: "pagewell.config.ts", state: "missing", required: true, about: error.message };
  }
}

/**
 * What a deploy needs. Each setting is only `set` or `missing`: never a value, a length or a part
 * of one, so the output is safe to paste anywhere, also by an AI agent.
 */
export async function diagnose(dir: string, env: Env, nodeVersion = process.versions.node): Promise<Check[]> {
  const settings = ENV_VARS.map(
    (v): Check => ({
      name: v.name,
      state: isSet(env, v.name) ? "set" : "missing",
      required: v.required,
      about: v.about,
    }),
  );
  return [nodeCheck(nodeVersion), await configCheck(dir), ...settings];
}

/** `pagewell doctor`: one line per check; exit 1 while a required one is missing. */
export async function doctor(
  dir: string,
  env: Env,
  out: Out,
  options: { json?: boolean } = {},
): Promise<number> {
  const checks = await diagnose(dir, env);
  const missing = checks.filter((c) => c.required && c.state === "missing").length;
  if (options.json) {
    out(JSON.stringify({ missing, checks }, null, 2));
    return missing > 0 ? 1 : 0;
  }
  out("Pagewell doctor (platform: node)");
  for (const c of checks) {
    const note = c.required ? c.about : `optional, ${c.about}`;
    out(`  ${c.state.padEnd(8)} ${c.name.padEnd(18)} ${note}`);
  }
  out(
    missing > 0
      ? `${missing} missing. Set them, then run doctor again.`
      : "Ready: every required setting is set.",
  );
  return missing > 0 ? 1 : 0;
}
