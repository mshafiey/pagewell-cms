import type { PluginScreenField } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { inboxPhotoUrl } from "./apps.api";
import { contactLink, entryRows, entryTitle, statusLabel } from "./inbox-view";

const fields: PluginScreenField[] = [
  { key: "headline", label: "Headline", kind: "textarea" },
  { key: "urgent", label: "Urgent", kind: "checkbox" },
  { key: "tags", label: "Tags", kind: "list", item: "text" },
  { key: "where", label: "Where", kind: "text" },
];

describe("inbox entries in the admin", () => {
  it("read as label and plain text, in the inbox's order, empty fields left out", () => {
    const data = { where: "", tags: ["roads", "city"], urgent: true, headline: "<b>Bridge</b> closed" };
    expect(entryRows(fields, data)).toEqual([
      { label: "Headline", value: "<b>Bridge</b> closed" },
      { label: "Urgent", value: "Yes" },
      { label: "Tags", value: "roads, city" },
    ]);
  });

  it("give an email address and a phone number to press", () => {
    const contact: PluginScreenField[] = [
      { key: "email", label: "Email", kind: "text" },
      { key: "phone", label: "Phone", kind: "text" },
    ];
    expect(entryRows(contact, { email: "sam+art@example.test", phone: "+49 (0)30 123-45" })).toEqual([
      { label: "Email", value: "sam+art@example.test", href: "mailto:sam%2Bart@example.test" },
      { label: "Phone", value: "+49 (0)30 123-45", href: "tel:+493012345" },
    ]);
  });

  it("keeps the 0 of a number without a country code", () => {
    expect(contactLink("phone", "(030) 123 45")).toBe("tel:03012345");
  });

  it.each([
    ["email", "sam@example.test?bcc=eve@example.test"],
    ["email", "sam@example.test,eve@example.test"],
    ["email", "sam@example.test\nBcc: eve@example.test"],
    ["email", "javascript:alert(1)"],
    ["phone", "call me"],
    ["phone", "123;ext=9#*"],
    ["website", "https://example.test"],
  ])("leave %s %j as words", (key, value) => {
    expect(contactLink(key, value)).toBeUndefined();
  });

  it("take their first text field as title, cut to 80 characters", () => {
    expect(entryTitle(fields, { headline: "x".repeat(100) })).toHaveLength(80);
    expect(entryTitle(fields, {})).toBe("Entry");
  });

  it("show a status as words", () => {
    expect(statusLabel("in-review")).toBe("In review");
  });
});

describe("inboxPhotoUrl", () => {
  it("points at the form's private photo route, each part encoded", () => {
    expect(inboxPhotoUrl("my-desk", "tip", "01abc-1.png")).toBe(
      "/api/admin/plugins/my-desk/forms/tip/photos/01abc-1.png",
    );
    expect(inboxPhotoUrl("a", "b", "../x")).toBe("/api/admin/plugins/a/forms/b/photos/..%2Fx");
  });
});
