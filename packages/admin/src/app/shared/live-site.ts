/** An address of the live website: it is on the admin's own origin. */
export const liveSiteUrl = (path = "/", origin = location.origin): string => `${origin}${path}`;
