import { BlockList, isIPv4, isIPv6 } from "node:net";

// Addresses a request from the server must never reach: this machine, the private network, link-local
// (cloud metadata), shared address space, multicast and reserved ranges.
const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  blocked.addSubnet(net, bits, "ipv4");
}
for (const [net, bits] of [
  ["::", 96], // unspecified, loopback and the old IPv4-compatible form
  ["100::", 64],
  ["2001:db8::", 32],
  ["2002::", 16], // 6to4: carries an IPv4 address that could be private
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  blocked.addSubnet(net, bits, "ipv6");
}

// IPv6 forms that carry an IPv4 address in their last 32 bits: mapped (`::ffff:a.b.c.d`) and NAT64.
const EMBEDS_IPV4 = /^(?:::ffff|64:ff9b:):([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

/** The IPv4 address inside a mapped or NAT64 IPv6 address, or null. */
function embeddedIpv4(ipv6: string): string | null {
  // The URL parser writes every IPv6 address one way (lower case, `::`, dotted tail as hex).
  const canonical = new URL(`http://[${ipv6}]`).hostname.slice(1, -1);
  const match = EMBEDS_IPV4.exec(canonical);
  if (!match) return null;
  const n = (Number.parseInt(match[1] as string, 16) << 16) | Number.parseInt(match[2] as string, 16);
  return [24, 16, 8, 0].map((shift) => (n >>> shift) & 0xff).join(".");
}

/** True only for an address on the public internet. Anything unparsable counts as not public. */
export function isPublicAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  if (isIPv4(ip)) return !blocked.check(ip, "ipv4");
  if (!isIPv6(ip)) return false;
  const inner = embeddedIpv4(ip);
  if (inner) return !blocked.check(inner, "ipv4");
  return !blocked.check(ip, "ipv6");
}
