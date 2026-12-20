/**
 * A plugin route's path from the raw request path, or null unless the request is under `<mount>/<id>/`.
 * Read from the raw URL, so an encoded or odd path can never shift where the plugin's path starts.
 */
export function pluginRoutePath(url: string, mount: string, id: string): string | null {
  const raw = new URL(url).pathname;
  const base = `${mount}/${id}`;
  return raw.startsWith(`${base}/`) ? raw.slice(base.length) : null;
}
