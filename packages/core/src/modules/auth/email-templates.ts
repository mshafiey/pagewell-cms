import type { EmailMessage } from "../../ports/email.js";

export type EmailKind = "invite" | "magic-link" | "password-reset" | NoticeKind;
/** Security notices after a change to the account; their link opens "My account". */
export type NoticeKind = "password-changed" | "sign-in-changed" | "two-factor-reset";

type Copy = { subject: string; intro: string; button: string; note: string };

const NOT_YOU =
  "If this was you, there is nothing to do. If not, reset your password now and tell the site owner.";

const COPY: Record<EmailKind, Copy> = {
  invite: {
    subject: "You are invited to Pagewell",
    intro: "You have been invited to manage a website with Pagewell.",
    button: "Accept the invite",
    note: "This link works once and expires soon. If you did not expect this, ignore this email.",
  },
  "magic-link": {
    subject: "Your Pagewell sign-in link",
    intro: "Use this link to sign in to Pagewell.",
    button: "Sign in",
    note: "This link works once and expires in 15 minutes. If you did not ask for it, ignore this email.",
  },
  "password-reset": {
    subject: "Reset your Pagewell password",
    intro: "Use this link to choose a new password.",
    button: "Reset password",
    note: "This link works once and expires soon. If you did not ask for it, ignore this email.",
  },
  "password-changed": {
    subject: "Your Pagewell password was changed",
    intro: "The password of your Pagewell account was just changed.",
    button: "Open my account",
    note: NOT_YOU,
  },
  "sign-in-changed": {
    subject: "A sign-in method of your Pagewell account changed",
    intro: "A passkey or authenticator app was just added to or removed from your Pagewell account.",
    button: "Open my account",
    note: NOT_YOU,
  },
  "two-factor-reset": {
    subject: "Your Pagewell sign-in methods were reset",
    intro:
      "A site owner removed your passkeys and authenticator app. You now sign in with your password alone; you can set up a new one in My account.",
    button: "Open my account",
    note: NOT_YOU,
  },
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Plain templates (HTML + text) with fixed texts. `dir="auto"` keeps them readable in RTL mail clients. */
export function renderEmail(kind: EmailKind, to: string, link: string): EmailMessage {
  // The caller builds the link from the configured origin; this only blocks `javascript:` and similar.
  const protocol = new URL(link).protocol;
  if (protocol !== "https:" && protocol !== "http:") throw new Error("email link must be http(s)");
  const c = COPY[kind];
  const href = escapeHtml(link);
  const html =
    `<!doctype html><html dir="auto"><body style="font-family:sans-serif;text-align:start">` +
    `<p>${c.intro}</p>` +
    `<p><a href="${href}" style="display:inline-block;padding:10px 16px;background:#1f2937;color:#fff;text-decoration:none;border-radius:6px">${c.button}</a></p>` +
    `<p>Or open this address: <br>${href}</p><p>${c.note}</p></body></html>`;
  const text = `${c.intro}\n\n${c.button}: ${link}\n\n${c.note}\n`;
  return { to, subject: c.subject, html, text };
}
