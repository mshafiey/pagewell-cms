# 0027 Node adapter and the outgoing-fetch port

- Status: proposed
- Date: 2026-12-19

## Context

`@pagewell/adapter-node` fills core's ports on Node (ADR 0004). Three points needed a rule:

- Core fetched a photo from an owner-given https address with the global `fetch`. It refuses IP
  numbers and local names, but a public name can resolve to a private address (or change its
  answer between a check and the connection). On a VPS or in a container the server can reach
  cloud metadata and the private network; a Worker cannot.
- Files on disk are named by storage keys: a key with `..` would leave the data folder.
- Every unknown address on the public site is a stored 404 page, so an unbounded page cache
  grows with every address an attacker asks for.

## Options

1. Outgoing requests: patch the global `fetch` in the adapter (hidden, needs `undici` as a new
   dependency to change its connector); or a port that core calls and each adapter fills.
2. The check: resolve the name, check, then fetch (a second lookup can answer differently); or
   check in the socket's own lookup, so the address checked is the address connected to.

## Decision

- Core gets the port `OutgoingFetch` (`platform.fetch`, `deps.fetch`): GET of a URL with a
  signal and headers, **never following a redirect**. Core's photo fetch calls it once per hop
  and checks every next address itself. `globalFetch` is the plain implementation (Workers, tests).
- adapter-node's `guardedFetch` uses `node:https` with a `lookup` that refuses the connection
  unless every resolved address is public: no loopback, private, shared (100.64/10), link-local,
  unique-local, multicast, documentation or reserved range, IPv4 or IPv6, including an IPv4
  address inside a mapped, IPv4-compatible, NAT64 or 6to4 IPv6 address. A bare IP number is
  checked before connecting. Only `https:` is accepted.
- Storage keys: core exports `isStorageKey` (media keys and backup slots, the only keys core
  writes); `diskStorage` refuses any other key. `diskAssets` reads only plain relative names.
- The Node page cache is an LRU with an entry cap (2000) and a byte cap (64 MiB).
- `Kv` is a table of the adapter (`adapter_kv`) in the site's SQLite file, outside core's
  migrations; expired keys are dropped on read and swept every 100 writes.
- The caller's address is the socket's; behind a proxy, the operator names the header the proxy
  sets and its last entry is used. A missing or malformed header gives no address, so sign-in
  fails closed (ADR 0026).
- Without a captcha the adapter refuses to start in `production`; elsewhere every token passes.
- Minimum Node is 22.16: `StatementSync.setReturnArrays` came in 22.16.0 (`node:sqlite` without a
  flag in 22.13).

## Consequences

- Every `Platform` now carries `fetch`; the Cloudflare adapter passes `globalFetch`.
- The photo fetch on Node cannot reach the host's own network, even through a redirect.
- Each Node process has its own page cache and rate-limit counters (as planned for one process).
