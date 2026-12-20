import { AppError, openUploadLink, useUploadLink } from "@pagewell/core";
import { type Context, Hono } from "hono";
import { html, raw } from "hono/html";
import type { ServerEnv } from "../env.js";

// The page of an upload link from the owner's AI: a plain form, no script. The owner picks one photo and
// sends it; the signed link is the key (30 minutes, one file) and the photo goes into the library as the AI's.

const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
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
  "body{font:17px/1.5 system-ui,sans-serif;max-width:32rem;margin:0 auto;padding:2rem 1rem;color:#16151f}h1{font-size:1.4rem}button,input{font:inherit;min-height:44px}button{padding:.5rem 1.2rem;border:0;border-radius:10px;background:#2563eb;color:#fff;margin-block-start:1rem}p.note{color:#5d5a72;font-size:15px}";
const ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const OLD = "This link has been used or is too old. Ask your AI for a new one.";

function page(title: string, body: ReturnType<typeof html>, status = 200): Response {
  const doc = html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${raw(STYLE)}</style></head><body><h1>${title}</h1>${body}</body></html>`;
  return new Response(String(doc), { status, headers: HEADERS });
}

const form = html`<p>Your AI asked for a photo. Choose one photo from this device and send it.</p>
<form method="post" enctype="multipart/form-data"><input type="file" name="file" accept="${ACCEPT}" required aria-label="Photo"><br><button type="submit">Send the photo</button></form>
<p class="note">The photo goes into your website's photo library. Visitors see it only when it is on a page you approve.</p>`;

// Built once per request by the app (with the plugin hooks on its bus).
const depsOf = (c: Context<ServerEnv>) => c.get("deps");

/** `/upload/:token`. A wrong or old token costs no database query; every refusal is a page in plain words. */
export const uploadRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .get("/:token", async (c) => {
    const open = await openUploadLink(depsOf(c), c.req.param("token"));
    return open ? page("Send a photo", form) : page("Link not valid", html`<p>${OLD}</p>`, 410);
  })
  .post("/:token", async (c) => {
    // An old or wrong link is refused before the body is read.
    if (!(await openUploadLink(depsOf(c), c.req.param("token")))) {
      return page("Link not valid", html`<p>${OLD}</p>`, 410);
    }
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const file = body.file;
    if (!(file instanceof File) || file.size === 0) {
      return page("No photo", html`<p>Choose a photo first.</p>${form}`, 400);
    }
    const deps = depsOf(c);
    try {
      await useUploadLink(deps, c.req.param("token"), {
        bytes: await file.arrayBuffer(),
        mimeType: file.type,
      });
    } catch (err) {
      // The person is not in the admin: a page in plain words, never the JSON error.
      if (!(err instanceof AppError)) deps.log.error("upload link failed", { error: err });
      const message = err instanceof AppError ? err.message : "The photo could not be saved. Try again.";
      const status = err instanceof AppError && err.code === "not_found" ? 410 : 400;
      return page("Not sent", html`<p>${message}</p>`, status);
    }
    return page("Thank you", html`<p>Your AI has the photo now. Go back to your chat.</p>`);
  });
