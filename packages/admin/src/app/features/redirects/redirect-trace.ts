import type { Redirect } from "@pagewell/schemas";

export interface Trace {
  hops: { from: string; to: string; status: number }[];
  final: string;
  problem: "loop" | "too-long" | null;
}

const MAX_HOPS = 5;

/** Follows the stored redirects from `path`, like a visitor's browser would. Pure, no network. */
export function traceRedirect(redirects: Redirect[], path: string): Trace {
  const byFrom = new Map(redirects.map((r) => [r.from, r]));
  const hops: Trace["hops"] = [];
  const seen = new Set<string>([path]);
  let cur = path;
  for (let r = byFrom.get(cur); r; r = byFrom.get(cur)) {
    hops.push({ from: r.from, to: r.to, status: r.status });
    cur = r.to;
    if (seen.has(cur)) return { hops, final: cur, problem: "loop" };
    seen.add(cur);
    if (hops.length >= MAX_HOPS) return { hops, final: cur, problem: "too-long" };
  }
  return { hops, final: cur, problem: null };
}
