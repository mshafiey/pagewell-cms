import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { IncomingMessage } from "node:http";
import { request } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";
import type { OutgoingFetch } from "@pagewell/core/ports";
import { isPublicAddress } from "./addresses.js";

/** The error a refused address gives; the caller sees only that the fetch failed. */
export class BlockedAddressError extends Error {
  readonly code = "ERR_BLOCKED_ADDRESS";
  constructor(host: string) {
    super(`refused to connect to ${host}: not a public address`);
  }
}

/**
 * Wraps a DNS lookup so a connection only goes to public addresses. It runs for the very address
 * the socket connects to, so a name that changes its answer between a check and the connection
 * (DNS rebinding) is still refused. One private answer refuses the whole name.
 */
export function publicOnlyLookup(lookup: LookupFunction = dnsLookup as LookupFunction): LookupFunction {
  return (hostname, options, callback) => {
    lookup(hostname, options, (err, address: string | LookupAddress[], family?: number) => {
      if (err) return callback(err, address as string, family);
      const all = Array.isArray(address) ? address.map((a) => a.address) : [address];
      if (all.length === 0 || !all.every(isPublicAddress)) {
        return callback(new BlockedAddressError(hostname), address as string, family);
      }
      callback(null, address as string, family);
    });
  };
}

// Statuses that must not carry a body in a `Response`.
const NO_BODY = new Set([204, 205, 304]);

/** A Node response as a web `Response`. */
export function toResponse(res: IncomingMessage): Response {
  const headers = new Headers();
  for (const [name, value] of Object.entries(res.headers)) {
    for (const one of Array.isArray(value) ? value : [value ?? ""]) headers.append(name, one);
  }
  const status = res.statusCode ?? 502;
  if (NO_BODY.has(status)) res.resume();
  const body = NO_BODY.has(status) ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>);
  return new Response(body, { status, statusText: res.statusMessage ?? "", headers });
}

/**
 * The outgoing fetch for Node: https only, never follows a redirect (the caller checks each hop and
 * calls again), and connects only to public addresses after the name is resolved, IPv4 and IPv6.
 */
export function guardedFetch(options: { lookup?: LookupFunction } = {}): OutgoingFetch {
  const lookup = publicOnlyLookup(options.lookup);
  return (url, init) =>
    new Promise<Response>((resolve, reject) => {
      const host = url.hostname.replace(/^\[|\]$/g, "");
      // A bare IP number skips the lookup, so it is checked here.
      if (url.protocol !== "https:" || (isIP(host) && !isPublicAddress(host))) {
        return reject(new BlockedAddressError(host));
      }
      const method = init.method ?? "GET";
      const req = request(url, { method, headers: init.headers, signal: init.signal, lookup });
      req.on("response", (res) => {
        try {
          resolve(toResponse(res));
        } catch (error) {
          // A status a `Response` cannot carry (outside 200–599).
          res.destroy();
          reject(error);
        }
      });
      req.on("error", reject);
      req.end(init.body);
    });
}
