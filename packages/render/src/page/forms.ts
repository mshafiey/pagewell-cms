import type { Block, Locale } from "@pagewell/schemas";
import { EMPTY, type Html, html } from "../internal/html.js";
import { split } from "./parts.js";
import type { RenderContext } from "./types.js";
import { UI } from "./words.js";
import { PERSONAL_UI } from "./words-personal.js";

// The visitor forms, drawn by the server: a theme prints them as `formHtml`. `/forms.js` adds the
// captcha and posts them; with no captcha key it says so on Send (a local site sends without). A hidden `website` field catches bots.

type Contact = Extract<Block, { type: "contact" }>["data"];

export const FORMS_JS = html`<script defer src="/forms.js"></script>`;
export const TRAP = html`<div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>`;
export const STATUS = html`<div class="pb-ts"></div><p class="pb-msg" role="status" hidden></p>`;

export const field = (label: string, input: Html) =>
  html`<label class="pb-l"><span>${label}</span>${input}</label>`;

/** What `/forms.js` reads: the captcha key, or that this local site sends without a check. */
export const botCheck = (c: RenderContext) =>
  c.captchaOff ? html` data-no-check="1"` : html` data-site-key="${c.captchaSiteKey ?? ""}"`;

/** The contact form. */
export function contactForm(c: RenderContext): Html {
  const ui = UI[c.locale];
  const done = ui.request;
  return html`<form class="form" method="post" data-pw-form="contact"${botCheck(c)} data-off="${ui.formOff}" data-thanks="${done.thanks}" data-error="${done.error}"><input type="hidden" name="locale" value="${c.locale}"><input class="fld" name="name" required maxlength="100" placeholder="${ui.name}" aria-label="${ui.name}"><input class="fld" type="email" name="email" required maxlength="254" placeholder="${ui.email}" aria-label="${ui.email}"><textarea class="fld tall" name="message" required maxlength="2000" placeholder="${ui.msg}" aria-label="${ui.msg}"></textarea>${TRAP}${STATUS}<button class="btn-s" type="submit">${ui.send}</button></form>${FORMS_JS}`;
}

/** The newsletter sign-up form. */
export function newsletterForm(d: { heading: string; button?: string | undefined }, c: RenderContext): Html {
  const ui = UI[c.locale];
  const w = ui.newsletter;
  return html`<form method="post" data-pw-form="newsletter"${botCheck(c)} data-off="${ui.formOff}" data-thanks="${w.thanks}" data-error="${w.error}"><input type="hidden" name="locale" value="${c.locale}"><input class="fld" type="email" name="email" required maxlength="254" autocomplete="email" dir="ltr" aria-label="${d.heading}">${TRAP}<button class="btn-s" type="submit">${d.button || "→"}</button>${STATUS}</form>${FORMS_JS}`;
}

/** A request sent as a contact message: `/forms.js` joins the fields marked `data-label` into the message. */
export function requestForm(c: RenderContext, subject: string, extra: Html, button?: string): Html {
  const ui = UI[c.locale];
  const done = ui.request;
  return html`<form class="form pb-req" method="post" data-pw-form="request"${botCheck(c)} data-off="${ui.formOff}" data-subject="${subject}" data-thanks="${done.thanks}" data-error="${done.error}"><input type="hidden" name="locale" value="${c.locale}">${field(ui.name, html`<input class="fld" name="name" required maxlength="100">`)}${field(ui.email, html`<input class="fld" type="email" name="email" required maxlength="254">`)}${extra}${TRAP}${STATUS}<button class="btn-s" type="submit">${button || done.send}</button></form>${FORMS_JS}`;
}

/** The book recommendation form of the personal sections. */
export function recommendForm(button: string | undefined, c: RenderContext): Html {
  const ui = PERSONAL_UI[c.locale];
  const extra = html`${field(ui.bookTitle, html`<input class="fld" name="book" required maxlength="160" data-label="${ui.bookTitle}">`)}${field(ui.why, html`<input class="fld" name="why" maxlength="160" data-label="${ui.why}">`)}`;
  return requestForm(c, ui.recSubject, extra, button);
}

const TOPIC_WORDS: Record<Locale, { topic: string; time: string; subject: string }> = {
  en: { topic: "What is it about?", time: "Preferred time", subject: "Contact" },
  fa: { topic: "موضوع چیست؟", time: "زمان دلخواه", subject: "تماس" },
  de: { topic: "Worum geht es?", time: "Wunschtermin", subject: "Kontakt" },
};

/** One group of chips; `first` checks the first chip (topics), slots start with none. */
function chips(name: string, label: string, list: readonly string[], first: boolean): Html {
  return html`${list.map((t, i) => html`<label class="chip ct-chip"><input type="radio" name="${name}" value="${t}" data-label="${label}"${first && i === 0 ? html` checked` : EMPTY}><span>${t}</span></label>`)}`;
}

export const hasTopics = (d: Contact) => split(d.topics).length > 0 || split(d.slots).length > 0;

/** Contact with topic chips and time slots: chips are radios, so the choice goes into the message. */
export function topicForm(d: Contact, c: RenderContext): Html {
  const w = TOPIC_WORDS[c.locale];
  const ui = UI[c.locale];
  const topics = split(d.topics).slice(0, 8);
  const slots = split(d.slots).slice(0, 12);
  const slotsTitle = d.slotsTitle || w.time;
  const topicSet = topics.length
    ? html`<fieldset class="ct-set"><legend>${w.topic}</legend><div class="chips">${chips("topic", w.topic, topics, true)}</div></fieldset>`
    : EMPTY;
  const slotSet = slots.length
    ? html`<fieldset class="ct-set ct-demo"><legend>${slotsTitle}</legend>${d.slotsText ? html`<p>${d.slotsText}</p>` : EMPTY}<div class="ct-slots">${chips("slot", slotsTitle, slots, false)}</div></fieldset>`
    : EMPTY;
  const message = field(
    ui.msg,
    html`<textarea class="fld tall" name="message" required maxlength="1500" data-label="${ui.msg}"></textarea>`,
  );
  return requestForm(c, d.heading || w.subject, html`${topicSet}${message}${slotSet}`, ui.send);
}
