/** One email. Both bodies are made by core templates, never from raw user HTML. */
export type EmailMessage = { to: string; subject: string; html: string; text: string };

/** Port for sending email (sign-in links, password reset, invites, form copies). */
export type EmailSender = {
  /** Never throws and never says why it failed: callers answer the same for any address. */
  send(message: EmailMessage): Promise<boolean>;
  /** Emails kept instead of sent (local dev and tests). Empty when a real provider sends. */
  readonly outbox: readonly EmailMessage[];
  /** True when the site has no email provider: screens then offer no email link. */
  readonly off?: boolean;
};

/** Test fake: keeps every email in `outbox`. With `failing`, every send returns false and keeps nothing. */
export function recordingEmail(options: { failing?: boolean } = {}): EmailSender {
  const outbox: EmailMessage[] = [];
  return {
    outbox,
    async send(message) {
      if (options.failing) return false;
      outbox.push({ ...message });
      return true;
    },
  };
}
