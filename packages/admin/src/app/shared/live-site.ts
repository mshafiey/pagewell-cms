/** The website's address. The server names it in the page when the admin has an address of its own. */
export const siteOrigin = (page: Document = document): string =>
  page.querySelector<HTMLMetaElement>('meta[name="pw-site"]')?.content || location.origin;

/** An address of the live website. */
export const liveSiteUrl = (path = "/", origin = siteOrigin()): string => `${origin}${path}`;
