// Protocol versions (ADR 0024). The stateless revision carries its version in each request's `_meta`;
// the older revisions agree on one in `initialize`. The handler answers both in the same stateless way.

/** The stateless revision: no `initialize`, a version in every request, `server/discover`. */
export const STATELESS_VERSION = "2026-07-28";

/** Revisions with the `initialize` handshake, newest first. The first one is the answer to an unknown ask. */
export const HANDSHAKE_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

export const SUPPORTED_VERSIONS: readonly string[] = [STATELESS_VERSION, ...HANDSHAKE_VERSIONS];

/** JSON-RPC error code of the stateless revision for a version the server does not speak (HTTP 400). */
export const UNSUPPORTED_PROTOCOL_VERSION = -32022;

const VERSION_KEY = "io.modelcontextprotocol/protocolVersion";

/** The version a request names in `params._meta`, if any. */
export function requestVersion(params: Record<string, unknown> | undefined): unknown {
  const meta = params?._meta;
  return typeof meta === "object" && meta !== null
    ? (meta as Record<string, unknown>)[VERSION_KEY]
    : undefined;
}

/** The version to answer `initialize` with: the one asked for when known, else the newest handshake one. */
export function handshakeVersion(asked: unknown): string {
  return HANDSHAKE_VERSIONS.find((v) => v === asked) ?? HANDSHAKE_VERSIONS[0];
}
