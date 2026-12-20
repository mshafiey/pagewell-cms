import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** A strong-looking secret for tests; doctor output must never contain it. */
export const TEST_SECRET = "test-secret-Qw8rT2yU4iO6pA1sD3fG5hJ7";

/** A temporary project folder with a config file (none when `config` is null). */
export async function tempProject(config: string | null = 'export default { platform: "node" };\n') {
  const dir = await mkdtemp(join(tmpdir(), "pw-cli-"));
  if (config !== null) await writeFile(join(dir, "pagewell.config.ts"), config);
  return { dir, remove: () => rm(dir, { recursive: true, force: true }) };
}

/** Collects printed lines. */
export function lines() {
  const all: string[] = [];
  return { out: (line: string) => void all.push(line), all, text: () => all.join("\n") };
}
