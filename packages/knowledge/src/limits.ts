/** Lengths in characters, the same in the guides and in the warnings of write answers. */
export const TEXT_LIMITS = { title: 60, summary: 160, seoTitle: 70, seoDescription: 160 } as const;
export type LimitedField = keyof typeof TEXT_LIMITS;

/**
 * The services whose videos and audio can play on a page. Plain text on purpose (this package has no
 * runtime dependency); a test keeps it equal to `EMBED_SERVICES` in `@pagewell/schemas`.
 */
export const EMBED_SERVICE_NAMES = "YouTube, Vimeo, Spotify, Castbox";
