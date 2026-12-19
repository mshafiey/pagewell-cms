import { secureHeaders } from "hono/secure-headers";

/**
 * Headers on every admin API answer (JSON, errors, 404): the API never serves HTML, so nothing may
 * load or frame it. Hono's defaults stay on (nosniff, `no-referrer`, same-origin CORP and COOP);
 * these are tightened. HSTS is ignored by browsers on plain `http://localhost`.
 */
export const apiHeaders = secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  strictTransportSecurity: "max-age=63072000; includeSubDomains",
  xFrameOptions: "DENY",
});
