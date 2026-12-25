/**
 * The screen of the admin a click on a link asks for, as a path for the router. Null when the browser should handle it:
 * another address, a new tab, a download, or a click with a key held down.
 */
export function screenOfLink(event: MouseEvent, base: string): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element).closest("a");
  if (!link?.href || link.target || link.hasAttribute("download")) return null;
  const [to, start] = [new URL(link.href), new URL(base)];
  if (to.origin !== start.origin || !to.pathname.startsWith(start.pathname)) return null;
  return `/${to.pathname.slice(start.pathname.length)}${to.search}${to.hash}`;
}
