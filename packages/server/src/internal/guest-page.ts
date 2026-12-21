import { html, raw } from "hono/html";

// The plain pages that people without an account reach by a secret link: an upload link from the owner's AI
// and a guest answer link. A form and text only, no script; never stored by a cache, never indexed.

export const GUEST_PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  // same-origin, not no-referrer: a form sent from a no-referrer page carries `Origin: null`.
  "referrer-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "strict-transport-security": "max-age=63072000",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

const STYLE =
  "body{font:17px/1.5 system-ui,sans-serif;max-width:32rem;margin:0 auto;padding:2rem 1rem;color:#16151f}h1{font-size:1.4rem}fieldset{border:0;padding:0;margin:0}label{display:block;margin-block:.5rem}textarea{inline-size:100%;font:inherit}button,input{font:inherit;min-height:44px}button{padding:.5rem 1.2rem;border:0;border-radius:10px;background:#2563eb;color:#fff;margin-block-start:1rem}p.note{color:#5d5a72;font-size:15px}";

/** One page: the title as its heading, then `body`. Text in `title` and `body` is escaped by `html`. */
export function guestPage(title: string, body: ReturnType<typeof html>, status = 200): Response {
  const doc = html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title><style>${raw(STYLE)}</style></head>
<body><h1>${title}</h1>${body}</body></html>`;
  return new Response(String(doc), { status, headers: GUEST_PAGE_HEADERS });
}
