import type { OutgoingFetch } from "@pagewell/core/ports";

/** The error a refused address gives; the caller sees only that the fetch failed. */
export class BlockedUrlError extends Error {
  readonly code = "ERR_BLOCKED_ADDRESS";
  constructor(host: string) {
    super(`refused to fetch ${host}: not a public https name`);
  }
}

// A bare IPv4 address, also in the short, octal and hex forms URL parsing turns into dotted quads.
const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;
// Names that only mean something inside a network: this machine, mDNS, and private name spaces.
const PRIVATE_NAME = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|home\.arpa)$/;

/** True when `hostname` (as `URL` gives it) is a name on the public internet, not an address. */
export function isPublicName(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || IPV4.test(host)) return false;
  // A single label (`intranet`) is resolved by search domains, never by public DNS.
  if (!host.includes(".")) return false;
  return !PRIVATE_NAME.test(host);
}

/**
 * The outgoing fetch for Workers: https only, never follows a redirect (the caller checks each hop
 * and calls again), and refuses bare IP addresses and private names. A Worker cannot see the
 * resolved address, so names that resolve to a private address are not checked here: Workers run
 * on Cloudflare's network, which has no route to the owner's private network.
 */
export function workerFetch(fetcher: typeof fetch = fetch): OutgoingFetch {
  return async (url, init) => {
    if (url.protocol !== "https:" || url.username || url.password || !isPublicName(url.hostname)) {
      throw new BlockedUrlError(url.hostname);
    }
    return fetcher(url, { ...init, redirect: "manual" });
  };
}
