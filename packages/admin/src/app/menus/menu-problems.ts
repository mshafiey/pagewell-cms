import type { FieldProblems } from "../core/api";
import { linkAddress } from "../posts/link-address";
import type { LinkProblems } from "./menu-link";
import { type MenuRow, pathsOf } from "./menu-rows";

/** The rows as they are sent: each typed address as the full address it means. */
export const readyRows = (rows: readonly MenuRow[]): MenuRow[] =>
  rows.map((row) =>
    row.target.kind === "url"
      ? { ...row, target: { kind: "url", href: linkAddress(row.target.href) ?? row.target.href } }
      : row,
  );

/** What the person must correct before the menu can be sent, by row. */
export function missingIn(rows: readonly MenuRow[]): Record<number, LinkProblems> {
  const problems: Record<number, LinkProblems> = {};
  rows.forEach(({ label, target }, i) => {
    const found: LinkProblems = {};
    if (!label.trim()) found.label = "Write the words visitors tap.";
    if (target.kind === "url" && linkAddress(target.href) === null) found.target = "This is not an address.";
    if (found.label || found.target) problems[i] = found;
  });
  return problems;
}

/** The problems the server found, each at its own link. */
export function refusedIn(rows: readonly MenuRow[], fields: FieldProblems): Record<number, LinkProblems> {
  const paths = pathsOf(rows);
  const problems: Record<number, LinkProblems> = {};
  for (const [path, [message]] of Object.entries(fields)) {
    const at = paths.findIndex((p) => path.startsWith(`${p}.label`) || path.startsWith(`${p}.target`));
    if (at < 0 || !message) continue;
    problems[at] = { ...problems[at], [path.startsWith(`${paths[at]}.label`) ? "label" : "target"]: message };
  }
  return problems;
}
