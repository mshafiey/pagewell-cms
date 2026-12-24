import { memoryLogSink } from "@pagewell/core/ports";
import { describe, expect, it, vi } from "vitest";
import { emailSenderFrom, parseSender } from "./email.js";

const message = {
  to: "reader@example.test",
  subject: "Your Pagewell sign-in link",
  html: "<p>SECRETLINK</p>",
  text: "SECRETLINK",
};
const FROM = "Site <no-reply@site.example>";
const resend = { RESEND_API_KEY: "resend-key", EMAIL_FROM: FROM };
const both = { ...resend, BREVO_API_KEY: "brevo-key" };

function setup(settings: Record<string, unknown>, answer: () => Response = () => new Response("{}")) {
  const fetcher = vi.fn(async (_url: string, _init: RequestInit) => answer());
  const log = memoryLogSink();
  const sender = emailSenderFrom(settings, log.sink, fetcher as unknown as typeof fetch);
  const sent = () => {
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
  };
  return { sender, fetcher, sent, logged: () => JSON.stringify(log.entries) };
}

describe("emailSenderFrom", () => {
  it("sends with Resend when only its key is there", async () => {
    const { sender, sent } = setup(resend);
    expect(await sender.send(message)).toBe(true);
    expect(sender.off).toBeUndefined();
    expect(sent()).toMatchObject({
      url: "https://api.resend.com/emails",
      headers: { authorization: "Bearer resend-key" },
      body: {
        from: FROM,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      },
    });
  });

  it("sends with Brevo when its key is there, also with a Resend key", async () => {
    const { sender, sent } = setup(both);
    expect(await sender.send(message)).toBe(true);
    expect(sent().url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(sent().headers["api-key"]).toBe("brevo-key");
    expect(sent().headers.authorization).toBeUndefined();
    expect(sent().body).toEqual({
      sender: { name: "Site", email: "no-reply@site.example" },
      to: [{ email: message.to }],
      subject: message.subject,
      htmlContent: message.html,
      textContent: message.text,
    });
  });

  it("leaves an old Brevo key unused with EMAIL_PROVIDER=resend", async () => {
    const { sender, sent } = setup({ ...both, EMAIL_PROVIDER: "resend" });
    expect(await sender.send(message)).toBe(true);
    expect(sent().url).toBe("https://api.resend.com/emails");
    expect(sent().headers["api-key"]).toBeUndefined();
  });

  it.each([
    ["nothing is set", {}],
    ["the key is missing", { EMAIL_FROM: FROM }],
    ["the sender is missing", { RESEND_API_KEY: "resend-key", EMAIL_FROM: " " }],
    ["Resend is chosen without its key", { BREVO_API_KEY: "k", EMAIL_FROM: FROM, EMAIL_PROVIDER: "resend" }],
  ])("is off when %s", async (_name, settings) => {
    const { sender, fetcher } = setup(settings);
    expect(sender.off).toBe(true);
    expect(await sender.send(message)).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("answers false on a refusal and on a network error, and never logs the address or the link", async () => {
    const refused = setup(resend, () => new Response("no", { status: 422 }));
    const offline = setup(resend, () => {
      throw new Error("offline");
    });
    for (const { sender, logged } of [refused, offline]) {
      expect(await sender.send(message)).toBe(false);
      expect(logged()).toContain("email send failed");
      for (const secret of ["SECRETLINK", message.to, "resend-key"]) expect(logged()).not.toContain(secret);
    }
  });

  it("rejects an address or a subject that could add a header", async () => {
    const { sender, fetcher } = setup(resend);
    expect(await sender.send({ ...message, to: "a@b.test\r\nbcc: x@y.test" })).toBe(false);
    expect(await sender.send({ ...message, to: "not-an-address" })).toBe(false);
    expect(await sender.send({ ...message, subject: "hi\r\nbcc: x" })).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("parseSender", () => {
  it("splits a display name from the address", () => {
    expect(parseSender('"My Site" <a@x.test>')).toEqual({ name: "My Site", email: "a@x.test" });
    expect(parseSender("<a@x.test>")).toEqual({ email: "a@x.test" });
    expect(parseSender(" a@x.test ")).toEqual({ email: "a@x.test" });
  });
});
