import { createLogger } from "@pagewell/core";
import type { EmailMessage, EmailSender, LogSink } from "@pagewell/core/ports";

const BREVO = "https://api.brevo.com/v3/smtp/email";
const RESEND = "https://api.resend.com/emails";

/** A provider that takes longer than this did not send it: nothing waits without an end. */
const TIMEOUT_MS = 5000;

/** The settings of the email provider. Names only: values are never printed. */
export const EMAIL_SETTINGS = ["BREVO_API_KEY", "RESEND_API_KEY", "EMAIL_PROVIDER", "EMAIL_FROM"] as const;

/** For a site without an email provider: sends nothing and says so (`off`). */
export const noEmail: EmailSender = { off: true, outbox: [], send: async () => false };

const validAddress = (to: string) => to.length <= 254 && /^[^\s@<>,;]+@[^\s@<>,;]+$/.test(to);

/** `Site <no-reply@example.com>` or `no-reply@example.com`, as Brevo wants it. */
export function parseSender(from: string): { name?: string; email: string } {
  const text = from.trim();
  const open = text.lastIndexOf("<");
  if (open < 0 || !text.endsWith(">")) return { email: text };
  const name = text.slice(0, open).trim().replace(/^"|"$/g, "");
  const email = text.slice(open + 1, -1).trim();
  return name ? { name, email } : { email };
}

type Call = { url: string; headers: Record<string, string>; body: unknown };

const brevoCall = (key: string, from: string, m: EmailMessage): Call => ({
  url: BREVO,
  headers: { "api-key": key, accept: "application/json" },
  body: {
    sender: parseSender(from),
    to: [{ email: m.to }],
    subject: m.subject,
    htmlContent: m.html,
    textContent: m.text,
  },
});

const resendCall = (key: string, from: string, m: EmailMessage): Call => ({
  url: RESEND,
  headers: { authorization: `Bearer ${key}` },
  body: { from, to: [m.to], subject: m.subject, html: m.html, text: m.text },
});

/**
 * The `EmailSender` port from the site's settings: Brevo or Resend, by the key that is there. With both
 * keys Brevo sends, unless `EMAIL_PROVIDER` is `resend`. Without a key or `EMAIL_FROM` email is off.
 * The log names the failure, never the address or the text: the text holds a sign-in link.
 */
export function emailSenderFrom(
  settings: Readonly<Record<string, unknown>>,
  sink: LogSink,
  fetcher: typeof fetch = fetch,
): EmailSender {
  const value = (name: (typeof EMAIL_SETTINGS)[number]) => {
    const raw = settings[name];
    return typeof raw === "string" ? raw.trim() : "";
  };
  const brevoKey = value("EMAIL_PROVIDER").toLowerCase() === "resend" ? "" : value("BREVO_API_KEY");
  const key = brevoKey || value("RESEND_API_KEY");
  const from = value("EMAIL_FROM");
  if (!key || !from) return noEmail;
  const log = createLogger("email", sink);

  async function send(message: EmailMessage): Promise<boolean> {
    if (!validAddress(message.to) || /[\r\n]/.test(message.subject)) {
      log.error("email rejected: bad address or subject");
      return false;
    }
    const call = (brevoKey ? brevoCall : resendCall)(key, from, message);
    try {
      const res = await fetcher(call.url, {
        method: "POST",
        headers: { ...call.headers, "content-type": "application/json" },
        body: JSON.stringify(call.body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.ok) return true;
      log.error("email send failed", { status: res.status });
    } catch (error) {
      log.error("email send failed", { error: error instanceof Error ? error.name : "unknown" });
    }
    return false;
  }
  return { outbox: [], send };
}
