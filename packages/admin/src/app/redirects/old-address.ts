/**
 * The path to store for an old address a person typed or pasted, also a full one: the server compares it with
 * the path of a visit, so it is decoded and ends with a slash (a visit without one is sent there first).
 * Null when it is not an address, or has a part after `?`, which no visit is compared with.
 */
export function oldPath(typed: string): string | null {
  const text = typed.trim();
  const full = /^https?:\/\//i.test(text);
  if (!text || (!full && !text.startsWith("/")) || text.startsWith("//")) return null;
  if (!URL.canParse(text, "https://site.invalid")) return null;
  const url = new URL(text, "https://site.invalid");
  if (url.search || url.pathname === "/") return null;
  const last = url.pathname.split("/").at(-1) ?? "";
  try {
    return decodeURI(last === "" || last.includes(".") ? url.pathname : `${url.pathname}/`);
  } catch {
    return null;
  }
}
