import { describe, expect, it } from "vitest";
import { renderEmail } from "./email-templates.js";

describe("renderEmail", () => {
  it("puts the link in both bodies and escapes it in the HTML", () => {
    const mail = renderEmail("magic-link", "a@example.test", "https://admin.example.test/x?a=1&b=2");
    expect(mail).toMatchObject({ to: "a@example.test", subject: "Your Pagewell sign-in link" });
    expect(mail.text).toContain("https://admin.example.test/x?a=1&b=2");
    expect(mail.html).toContain("https://admin.example.test/x?a=1&#38;b=2");
    expect(mail.html).toContain('dir="auto"');
  });

  it("refuses a link that is not http or https", () => {
    expect(() => renderEmail("invite", "a@example.test", "javascript:alert(1)")).toThrow();
  });
});
