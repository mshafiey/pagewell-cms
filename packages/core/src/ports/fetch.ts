/**
 * Port for requests to other servers (a photo from an https address). It never follows a redirect:
 * the caller checks each next address itself. An adapter whose host can reach a private network
 * refuses connections to private addresses here, after the name is resolved.
 */
export type OutgoingFetch = (url: URL, init: OutgoingInit) => Promise<Response>;

export type OutgoingInit = { signal: AbortSignal; headers: Record<string, string> };

/** The platform's own `fetch`, redirects returned to the caller. For hosts with no private network. */
export const globalFetch: OutgoingFetch = (url, init) => fetch(url, { ...init, redirect: "manual" });
