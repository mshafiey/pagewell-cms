// A preview is served on the admin's address, where the site's own links (`/en/about/`) would open the admin app.
// Here they are changed in the drawn page: to the preview itself, or to the public site.

const TAG = /<(?:a|area)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const ATTRIBUTE = /(\s)([^\s=>"'/]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>"']+)/g;
const LINK = /^(?:xlink:)?href$/i;
/** Photos and fonts: every address of the site serves them. */
const FILES = /^\/(?:media|fonts)\//;
const LANGUAGE_SWITCH = /^\/lang\/([^/]+)$/;
/** Starts with one slash: `//host` and `/\host` lead to another site. */
const SITE_PATH = /^\/(?![/\\])/;

const NAMED: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  sol: "/",
  colon: ":",
};
const unescapeHtml = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => {
    if (name) return NAMED[name.toLowerCase()] ?? all;
    const code = hex ? Number.parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

/** Gives every link of the page to `change`; `undefined` leaves it as it is. */
function changeLinks(html: string, change: (link: string) => string | undefined): string {
  return html.replace(TAG, (tag) =>
    tag.replace(ATTRIBUTE, (all, space: string, name: string, value: string) => {
      if (!LINK.test(name)) return all;
      const to = change(unescapeHtml(value.replace(/^(["'])(.*)\1$/s, "$2")).trim());
      return to === undefined ? all : `${space}${name}="${escapeHtml(to)}"`;
    }),
  );
}

/** The address of a link to one of the site's own pages; `undefined` for any other link, a file and a `#` link. */
function ownPage(link: string, base: string, own: readonly string[]): URL | undefined {
  if (link.startsWith("#") || !URL.canParse(link, base)) return undefined;
  const url = new URL(link, base);
  return own.includes(url.origin) && !FILES.test(url.pathname) ? url : undefined;
}

/** A path or a part of one with its letters as people read them; a broken `%` stays. */
export function readable(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** The page a link shows: the language switch names it in `next`. */
function pageOf(url: URL): string {
  const locale = LANGUAGE_SWITCH.exec(url.pathname)?.[1];
  if (!locale) return url.pathname + url.search;
  const next = url.searchParams.get("next") ?? "";
  return SITE_PATH.test(next) ? next : `/${locale}/`;
}

/**
 * The links of a theme preview stay in it: `?path=<page>` on the same address, which holds the token. `path`: the
 * page shown. `origins`: the addresses of the admin and the site. Outside links, files, `mailto:`, `tel:` and `#` stay.
 */
export function linksToPreview(html: string, path: string, origins: readonly [string, ...string[]]): string {
  const base = new URL(path, origins[0]).href;
  return changeLinks(html, (link) => {
    const url = ownPage(link, base, origins);
    return url && `?path=${encodeURIComponent(pageOf(url))}${url.hash}`;
  });
}

/** The links of a guest preview go to the public site: the guest's link is for one draft and opens nothing else. */
export function linksToSite(html: string, adminOrigin: string, siteOrigin: string): string {
  return changeLinks(html, (link) => {
    const url = ownPage(link, adminOrigin, [adminOrigin]);
    return url && siteOrigin + url.pathname + url.search + url.hash;
  });
}

/** `/`, or a language and at most three more parts. Not the search page: a preview sends no form. */
const PAGE = /^\/(?:[^/\s]{1,20}\/(?:(?!search\/)(?:[^/\s]{1,100}\/){1,3})?)?$/u;

/** Whether the theme preview can draw this address (it may still find nothing there). */
export const canPreview = (address: string): boolean =>
  SITE_PATH.test(address) && address.length <= 1000 && PAGE.test(readable(address.split(/[?#]/)[0] ?? ""));
