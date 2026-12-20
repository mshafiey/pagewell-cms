/**
 * The plugin API version plugins declare against (`requires: "^x.y.z"`, ADR 0029). Bumped by hand
 * with the contract: minor = an extension point was added, major = one changed or went away.
 * Before 1.0 a minor may break, so plugins pin `^0.y.0`.
 */
export const CORE_VERSION = "0.1.0";

const parts = (version: string) => version.replace("^", "").split(".").map(Number);

/**
 * npm caret rule: everything up to the range's first non-zero part must be equal, the rest must not
 * be older (`^1.2.3` = 1.x from 1.2.3, `^0.2.3` = 0.2.x from 0.2.3, `^0.0.3` = only 0.0.3).
 * Both values are already shaped by `PluginManifestSchema`.
 */
export function satisfiesCaret(version: string, range: string): boolean {
  const have = parts(version);
  const want = parts(range);
  const firstNonZero = want.findIndex((n) => n !== 0);
  const lead = firstNonZero === -1 ? 2 : firstNonZero;
  for (let i = 0; i < 3; i++) {
    const a = have[i] ?? 0;
    const b = want[i] ?? 0;
    if (a !== b) return i > lead && a > b;
  }
  return true;
}
