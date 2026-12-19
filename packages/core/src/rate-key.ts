/**
 * The rate-limit key for a caller's IP. IPv4 as is. IPv6 by its /64 prefix: one home or server
 * usually gets a whole /64 and could take a fresh address for every request. Missing (local tests only)
 * = one shared bucket.
 */
export function ipRateKey(ip: string | undefined): string {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const [head = "", tail = ""] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::")
    ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right]
    : left;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}
