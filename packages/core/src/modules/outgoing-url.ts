// The addresses core may send a request to (a photo to fetch, a webhook to call). The adapter's
// outgoing fetch checks again after the name is resolved (ADR 0027).

/**
 * An https address of a named host on the default port: never a bare IP number (v4 or v6, in any
 * form `URL` reads), a local name (`localhost`, `.local`, `.internal`, a single label) or a user name.
 */
export function safePublicUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  // A trailing dot ("localhost.") names the same host.
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const ipLike = /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");
  const local =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    !host.includes(".");
  if (url.protocol !== "https:" || url.port || url.username || url.password || ipLike || local) return null;
  return url;
}
