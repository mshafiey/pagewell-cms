import { answerPreviewLink, openAnswerLink } from "@pagewell/core";
import { GUEST_NOTE_MAX, GUEST_PREVIEW_PREFIX, type GuestAnswerInput } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { html, raw } from "hono/html";
import type { ServerEnv } from "../env.js";

// The page of a guest answer link (ADR 0061): a plain form, no script. The guest opens the draft, then
// approves it or asks for changes, with an optional note. The secret is the key; one answer ends the link.
// Nothing the guest wrote is ever drawn back into a page.

const HEADERS = {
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
  "body{font:17px/1.5 system-ui,sans-serif;max-width:32rem;margin:0 auto;padding:2rem 1rem;color:#16151f}h1{font-size:1.4rem}fieldset{border:0;padding:0;margin:0}label{display:block;margin-block:.5rem}textarea{inline-size:100%;font:inherit}button{font:inherit;min-height:44px;padding:.5rem 1.2rem;border:0;border-radius:10px;background:#2563eb;color:#fff;margin-block-start:1rem}p.note{color:#5d5a72;font-size:15px}";

const TITLE = "Your answer";
const ASKED = "You were asked to check a draft before it goes live. Open it, then send your answer.";
const OPEN_DRAFT = "Open the draft";
const APPROVE = "Approve";
const CHANGES = "Ask for changes";
const NOTE = "Note (optional, plain text)";
const SEND = "Send the answer";
const ONCE = "You can answer once. After that, this link stops working.";
const THANKS = "Thank you. Your answer was sent.";
const NOT_VALID = "This link is not valid. It may have been used, revoked or run out.";
const FAILED = "The answer could not be saved. Try again later.";
const CHECK =
  "Choose an answer. The note must be plain text, at most 1000 characters. Go back and try again.";

function page(title: string, body: ReturnType<typeof html>, status = 200): Response {
  const doc = html`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title><style>${raw(STYLE)}</style></head>
<body><h1>${title}</h1>${body}</body></html>`;
  return new Response(String(doc), { status, headers: HEADERS });
}

/** The form; it posts to its own address, so the secret is only in the link to the draft. */
const form = (token: string) => html`<p>${ASKED}</p>
<p><a href="${GUEST_PREVIEW_PREFIX}${token}" target="_blank" rel="noopener noreferrer">${OPEN_DRAFT}</a></p>
<form method="post"><fieldset><legend>${TITLE}</legend>
<label><input type="radio" name="decision" value="approve" required> ${APPROVE}</label>
<label><input type="radio" name="decision" value="changes"> ${CHANGES}</label></fieldset>
<label for="note">${NOTE}</label><textarea id="note" name="note" rows="5" maxlength="${GUEST_NOTE_MAX}" dir="auto"></textarea>
<button type="submit">${SEND}</button></form><p class="note">${ONCE}</p>`;

// One answer for every failure (wrong, malformed, answered, revoked, ended, published): no hint which.
const notValid = () => page(TITLE, html`<p>${NOT_VALID}</p>`, 404);

/** The form's two fields as sent; the service checks them (`GuestAnswerInputSchema`). */
async function readAnswer(c: Context<ServerEnv>): Promise<GuestAnswerInput> {
  const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const text = (value: unknown) => (typeof value === "string" ? value : undefined);
  return { decision: text(body.decision), note: text(body.note) } as GuestAnswerInput;
}

const isInvalid = (err: unknown) => err instanceof Error && err.name === "ZodError";

/** `/preview/answer/:token`. Built per request by the app (with the plugin hooks on its bus). */
export const answerRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .get("/:token", async (c) => {
    const token = c.req.param("token");
    return (await openAnswerLink(c.get("deps"), token)) ? page(TITLE, form(token)) : notValid();
  })
  .post("/:token", async (c) => {
    const deps = c.get("deps");
    try {
      const answered = await answerPreviewLink(deps, c.req.param("token"), await readAnswer(c));
      return answered ? page(TITLE, html`<p>${THANKS}</p>`) : notValid();
    } catch (err) {
      if (isInvalid(err)) return page(TITLE, html`<p>${CHECK}</p>`, 400);
      // Neither the secret nor the note goes to the log.
      deps.log.warn("guest answer failed");
      return page(TITLE, html`<p>${FAILED}</p>`, 500);
    }
  });
