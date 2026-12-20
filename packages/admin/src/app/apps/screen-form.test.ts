import type { Item, PluginScreenField } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { formValues, itemData, itemShareLocales, itemTitle, settingsBody } from "./screen-form";

const fields: PluginScreenField[] = [
  { key: "question", label: "Question", kind: "text" },
  { key: "order", label: "Order", kind: "number" },
  { key: "featured", label: "Featured", kind: "checkbox" },
  { key: "topic", label: "Topic", kind: "choice", choices: ["Delivery", "Other"] },
];
const item: Item = {
  id: "01JC8X2ZQ3V5W7Y9A1B3C5D7E9",
  type: "faq:question",
  locale: "en",
  slug: "delivery",
  data: { question: "Do you deliver?", order: 2, featured: true },
  status: "draft",
  publishedAt: null,
  updatedAt: "2026-12-20T10:00:00.000Z",
};

describe("schema screen form", () => {
  it("fills the inputs from an item and leaves the rest empty", () => {
    expect(formValues(fields, item.data)).toEqual({
      question: "Do you deliver?",
      order: "2",
      featured: true,
      topic: "",
    });
    expect(formValues(fields)).toEqual({ question: "", order: "", featured: false, topic: "" });
  });

  it("saves numbers as numbers and leaves empty optional inputs out", () => {
    const values = { question: "Open?", order: "3", featured: false, topic: "  " };
    expect(itemData(fields, values)).toEqual({ question: "Open?", order: 3, featured: false });
  });

  it("names an item by its first text field, else by its address", () => {
    expect(itemTitle(fields, item)).toBe("Do you deliver?");
    expect(itemTitle(fields, { ...item, data: {} })).toBe("delivery");
  });

  it("keeps settings the form does not show, and leaves an emptied one to its default", () => {
    const stored = { question: "Old", order: 1, extra: { nested: "x" } };
    const values = { question: "", order: "4", featured: true, topic: "Other" };
    expect(settingsBody(fields, stored, values)).toEqual({
      extra: { nested: "x" },
      order: 4,
      featured: true,
      topic: "Other",
    });
  });
});

describe("guest preview languages of a draft item", () => {
  const site = ["en", "fa"] as const;
  it("offers none without a public page and the item's own language for a page per language", () => {
    expect(itemShareLocales(null, [...site], item)).toEqual([]);
    expect(itemShareLocales({ mainLocale: null }, [...site], { ...item, locale: "fa" })).toEqual(["fa"]);
  });

  it("offers every site language for an item of every language only while it is saved in the main one", () => {
    expect(itemShareLocales({ mainLocale: "en" }, [...site], item)).toEqual(["en", "fa"]);
    expect(itemShareLocales({ mainLocale: "en" }, [...site], { ...item, locale: "fa" })).toEqual([]);
  });
});
