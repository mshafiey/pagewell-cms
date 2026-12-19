import { describe, expect, it } from "vitest";
import { CreateMenuInputSchema, MenuTargetSchema } from "./menu.js";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const link = (label: string) => ({ label, target: { kind: "page", id: ID } });

describe("MenuTargetSchema", () => {
  it("points at content by id or at a safe link", () => {
    expect(MenuTargetSchema.safeParse({ kind: "category", id: ID }).success).toBe(true);
    expect(MenuTargetSchema.safeParse({ kind: "url", href: "https://example.com" }).success).toBe(true);
  });

  it("refuses an unsafe link and a target with extra fields", () => {
    expect(MenuTargetSchema.safeParse({ kind: "url", href: "javascript:alert(1)" }).success).toBe(false);
    expect(MenuTargetSchema.safeParse({ kind: "page", id: ID, href: "/x" }).success).toBe(false);
  });
});

describe("CreateMenuInputSchema", () => {
  it("accepts two levels and fills in empty children", () => {
    const menu = CreateMenuInputSchema.parse({
      key: "main",
      locale: "fa",
      items: [{ ...link("خانه"), children: [link("درباره")] }, link("Contact")],
    });
    expect(menu.items[1]?.children).toEqual([]);
  });

  it("rejects a third level instead of dropping it", () => {
    const deep = { ...link("A"), children: [{ ...link("B"), children: [link("C")] }] };
    expect(CreateMenuInputSchema.safeParse({ key: "main", locale: "en", items: [deep] }).success).toBe(false);
  });
});
