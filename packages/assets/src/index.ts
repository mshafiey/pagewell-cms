import { fileURLToPath } from "node:url";

/**
 * The folder of the files a live site serves as they are: `ui.js`, `forms.js`,
 * `favicon.svg` and `fonts/*.woff2`.
 * An adapter serves it (Node: from disk; Cloudflare: as Workers static assets).
 */
export const ASSETS_DIR: string = fileURLToPath(new URL("../site/", import.meta.url));
