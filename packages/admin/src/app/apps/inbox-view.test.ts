import type { PluginScreenField } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { inboxPhotoUrl } from "./apps.api";
import { entryRows, entryTitle, statusLabel } from "./inbox-view";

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
