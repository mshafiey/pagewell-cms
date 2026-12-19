import { describe, expect, it } from "vitest";
import { NewsletterSubmitSchema } from "./messages.js";
import { ContactSubmitSchema, hasControlChars, PublicSearchQuerySchema } from "./public.js";

const contact = {
  name: "Sara",
  email: " Sara@Example.com ",
  message: "Hello\nAre you open on Friday?",
  locale: "en",
  captchaToken: "token",
};

describe("public forms", () => {
  it("accepts a contact message with line breaks and lowercases the email", () => {
    expect(ContactSubmitSchema.parse(contact).email).toBe("sara@example.com");
  });

  it("needs a captcha token", () => {
    const { captchaToken: _, ...noToken } = contact;
    expect(ContactSubmitSchema.safeParse(noToken).success).toBe(false);
    expect(NewsletterSubmitSchema.safeParse({ email: "a@example.com", locale: "fa" }).success).toBe(false);
  });

  it("refuses control characters and bidi overrides that could spoof the admin view", () => {
    expect(hasControlChars("a\u202eb")).toBe(true);
    expect(hasControlChars("a\u0007b")).toBe(true);
    expect(hasControlChars("سلام\u200cدنیا\n")).toBe(false);
    expect(ContactSubmitSchema.safeParse({ ...contact, message: "a\u2066b" }).success).toBe(false);
  });
});

describe("PublicSearchQuerySchema", () => {
  it("coerces numbers from the query string and caps them", () => {
    expect(PublicSearchQuerySchema.parse({ q: "x", limit: "5" }).limit).toBe(5);
    expect(PublicSearchQuerySchema.safeParse({ q: "x", offset: "501" }).success).toBe(false);
  });
});
