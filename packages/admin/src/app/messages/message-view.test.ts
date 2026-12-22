import type { Message } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { mailLink, messageRows, messageTitle } from "./message-view";

const message: Message = {
  id: "01JC8X2ZQ3V5W7Y9A1B3C5D7E9",
  kind: "contact",
  name: "Visitor",
  email: "visitor@example.com",
  message: "<b>Hi</b>\nhttps://example.com",
  locale: "fa",
  status: "new",
  createdAt: "2026-12-20T10:00:00.000Z",
};

describe("a visitor's message in the admin", () => {
  it("reads as labels and the visitor's words as they were typed", () => {
    expect(messageRows(message, "Persian").map((r) => `${r.label}: ${r.value}`)).toEqual([
      "Name: Visitor",
      "Email: visitor@example.com",
      "Message: <b>Hi</b>\nhttps://example.com",
      "Language: Persian",
    ]);
  });

  it("is only an address when it is a newsletter sign-up", () => {
    const signUp: Message = { ...message, kind: "newsletter", name: "", message: "" };
    expect(messageTitle(signUp)).toBe("visitor@example.com");
    expect(messageRows(signUp, "Persian").map((r) => r.label)).toEqual(["Email", "Language"]);
  });

  it("answers to the address alone, whatever stands in it", () => {
    expect(mailLink("a+b@example.com")).toBe("mailto:a%2Bb@example.com");
    expect(mailLink("a@example.com?bcc=b@example.com")).toBe("mailto:a@example.com%3Fbcc%3Db@example.com");
  });
});
