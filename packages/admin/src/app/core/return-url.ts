/**
 * The one page worth coming back to after sign-in: an AI app waits there for an answer. Anything
 * else in `next` is ignored, so a crafted link cannot steer a fresh sign-in somewhere else.
 */
export const safeReturnUrl = (url: string | null | undefined): string | null =>
  url?.startsWith("/oauth/authorize?") ? url : null;
