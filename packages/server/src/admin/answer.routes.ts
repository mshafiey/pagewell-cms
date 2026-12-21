import { answerPreviewLink, openAnswerLink } from "@pagewell/core";
import { GUEST_NOTE_MAX, GUEST_PREVIEW_PREFIX, GuestAnswerInputSchema } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { html } from "hono/html";
import type { ServerEnv } from "../env.js";
import { guestPage } from "../internal/guest-page.js";

// The page of a guest answer link (ADR 0061): a plain form, no script. The guest opens the draft, then
// approves it or asks for changes, with an optional note. The secret is the key; one answer ends the link.
// Nothing the guest wrote is ever drawn back into a page.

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

/** The form; it posts to its own address, so the secret is only in the link to the draft. */
const form = (token: string) => html`<p>${ASKED}</p>
<p><a href="${GUEST_PREVIEW_PREFIX}${token}" target="_blank" rel="noopener noreferrer">${OPEN_DRAFT}</a></p>
<form method="post"><fieldset><legend>${TITLE}</legend>
<label><input type="radio" name="decision" value="approve" required> ${APPROVE}</label>
<label><input type="radio" name="decision" value="changes"> ${CHANGES}</label></fieldset>
<label for="note">${NOTE}</label><textarea id="note" name="note" rows="5" maxlength="${GUEST_NOTE_MAX}" dir="auto"></textarea>
<button type="submit">${SEND}</button></form><p class="note">${ONCE}</p>`;

// One answer for every failure (wrong, malformed, answered, revoked, ended, live, trashed, deleted).
const notValid = () => guestPage(TITLE, html`<p>${NOT_VALID}</p>`, 404);

/** The form's two fields as sent, checked; null when they do not pass `GuestAnswerInputSchema`. */
async function readAnswer(c: Context<ServerEnv>) {
  const body: Record<string, unknown> = await c.req.parseBody().catch(() => ({}));
  const parsed = GuestAnswerInputSchema.safeParse({ decision: body.decision, note: body.note });
  return parsed.success ? parsed.data : null;
}

/** `/preview/answer/:token`. Built per request by the app (with the plugin hooks on its bus). */
export const answerRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .get("/:token", async (c) => {
    const token = c.req.param("token");
    return (await openAnswerLink(c.get("deps"), token)) ? guestPage(TITLE, form(token)) : notValid();
  })
  .post("/:token", async (c) => {
    const answer = await readAnswer(c);
    if (!answer) return guestPage(TITLE, html`<p>${CHECK}</p>`, 400);
    const deps = c.get("deps");
    try {
      const input = { decision: answer.decision, note: answer.note ?? undefined };
      const answered = await answerPreviewLink(deps, c.req.param("token"), input);
      return answered ? guestPage(TITLE, html`<p>${THANKS}</p>`) : notValid();
    } catch {
      // Neither the secret nor the note goes to the log.
      deps.log.warn("guest answer failed");
      return guestPage(TITLE, html`<p>${FAILED}</p>`, 500);
    }
  });
