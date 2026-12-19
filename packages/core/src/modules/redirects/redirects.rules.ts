/**
 * True when `from → to` would make a loop: following `to` through the existing redirects
 * (with `from` replaced by this new target) comes back to `from`. Chains are fine, loops are not.
 */
export function createsLoop(existing: ReadonlyMap<string, string>, from: string, to: string): boolean {
  const next = new Map(existing).set(from, to);
  let cur = to;
  for (let hops = 0; hops <= next.size; hops++) {
    if (cur === from) return true;
    const following = next.get(cur);
    if (following === undefined) return false;
    cur = following;
  }
  return true; // a loop that does not include `from` (should not exist): refuse anyway
}
