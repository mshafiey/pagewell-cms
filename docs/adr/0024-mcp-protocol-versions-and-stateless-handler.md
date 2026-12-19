# 0024 MCP protocol versions and a stateless handler

- Status: proposed
- Date: 2026-12-19

## Context

The owner's AI talks to a site over MCP (ADR 0003). The earlier codebase answered MCP over
Streamable HTTP with one JSON-RPC message per POST, no sessions and no server-sent events, and
spoke the revisions `2025-06-18`, `2025-03-26` and `2024-11-05`. Since then the specification
released `2025-11-25` (still with the `initialize` handshake) and `2026-07-28`, which makes MCP
stateless: no `initialize`, every request carries its version and client capabilities in `_meta`,
servers must answer `server/discover`, every result carries `resultType`, list and read results
carry a cache hint (`ttlMs`, `cacheScope`), `ping` is gone, a missing resource is Invalid Params
(`-32602`, was `-32002`), and an unknown version is error `-32022` with the supported list
(HTTP 400). AI apps move to new revisions at different speeds, so a site sees both kinds for a
while. The handler must also run on Node and on Workers with no HTTP framework.

## Options

1. Speak only `2026-07-28`: least code, but AI apps still on the handshake cannot connect.
2. Speak only the handshake revisions: works today, but a new client gets a version error.
3. Speak both in one stateless handler: the request's `_meta` version picks the result shape.

## Decision

- `@pagewell/mcp` exports `createMcpServer(options)`, built once at startup, and its
  `handle(message, request)`: one JSON-RPC message in, one reply out, `null` for a notification.
  It keeps no state between calls and knows no HTTP; `@pagewell/server` owns the transport,
  the token check and the headers.
- Supported: `2026-07-28` (stateless) and `2025-11-25`, `2025-06-18`, `2025-03-26`, `2024-11-05`
  (handshake). `initialize` answers the version asked for when it is a handshake one, else the
  newest handshake one.
- A request whose `_meta` names `2026-07-28` gets the stateless shape: `resultType: "complete"`,
  the server's identity in the result's `_meta`, and `ttlMs: 0, cacheScope: "private"` on
  `server/discover` and the list and read results (they belong to one site and person, and a
  plugin or a setting can change them). `initialize` and `ping` are then unknown methods.
- A `_meta` version the server does not support is refused with `-32022` and
  `{ supported, requested }`; the server maps that code to HTTP 400. A request with no `_meta`
  version is a handshake-revision request.
- `server/discover` is answered in both modes.
- No JSON-RPC batches, no server-to-client requests, no `subscriptions/listen`: the tool and
  prompt lists do not change while a site runs, except when a plugin is turned on or off.
- Tools are registered once: core tools, then extra tools from the server and from plugins. A
  repeated name throws at startup. Only an AI actor may call `handle` (ADR 0007).

## Consequences

- AI apps on either kind of revision connect to the same `/mcp` address.
- The HTTP part of `2026-07-28` (the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers,
  and status 400 for `-32022`) is checked in `@pagewell/server`.
- When the specification removes the handshake revisions, `initialize`, `ping` and the
  handshake codes can go in one change; the list lives in `src/versions.ts`.
