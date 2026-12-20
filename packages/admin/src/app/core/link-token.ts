const TOKEN = /^[A-Za-z0-9_-]{20,200}$/;

/**
 * The one-time token of an emailed or printed link. It lives in the URL fragment (`#token=…`), so the
 * browser never sends it to the server in a request line or a Referer. Null when missing or malformed.
 */
export function linkToken(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, "")).get("token");
  return token && TOKEN.test(token) ? token : null;
}

/** Removes the fragment from the address bar, so the token is not kept in history or shared by copy. */
export function forgetLinkToken(location: Location, history: History): void {
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
}
