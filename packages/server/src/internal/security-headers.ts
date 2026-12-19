import { createMiddleware } from "hono/factory";
import { secureHeaders } from "hono/secure-headers";

/**
 * Headers on every admin API answer (JSON, errors, 404): the API never serves HTML, so nothing may
 * load or frame it. Hono's defaults stay on (nosniff, `no-referrer`, same-origin CORP and COOP);
 * these are tightened. HSTS is ignored by browsers on plain `http://localhost`.
 */
const API_HEADERS = {
  contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  // No `includeSubDomains`: the owner's other hosts are theirs.
  strictTransportSecurity: "max-age=63072000",
  xFrameOptions: "DENY",
};

export const apiHeaders = secureHeaders(API_HEADERS);

const missingApiHeaders = secureHeaders({ ...API_HEADERS, overwrite: false });

/**
 * For routes with their own pages (upload and preview links): a page keeps its headers, and an answer
 * without them (a JSON error: rate limit, origin, body cap) gets the API headers and `no-store`.
 */
export const fallbackApiHeaders = createMiddleware(async (c, next) => {
  await missingApiHeaders(c, next);
  if (!c.res.headers.has("cache-control")) c.res.headers.set("cache-control", "no-store");
});
