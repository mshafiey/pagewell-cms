import type { Item, PluginScreenField } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { formValues, itemData, itemShareLocales, itemTitle, listEntries, settingsBody } from "./screen-form";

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

describe("list and group inputs", () => {
  const nested: PluginScreenField[] = [
    { key: "currencies", label: "Currencies", kind: "list", item: "text", maxItems: 5 },
    { key: "sizes", label: "Sizes", kind: "list", item: "number" },
    {
      key: "account",
      label: "Account",
      kind: "group",
      fields: [
        { key: "holder", label: "Holder", kind: "text" },
        { key: "shared", label: "Shared", kind: "checkbox" },
      ],
    },
  ];

  it("shows a list one entry per line and a group as its own inputs", () => {
    const data = { currencies: ["EUR", "USD"], sizes: [10], account: { holder: "Studio", shared: true } };
    expect(formValues(nested, data)).toEqual({
      currencies: "EUR\nUSD",
      sizes: "10",
      "account.holder": "Studio",
      "account.shared": true,
    });
    expect(formValues(nested)).toEqual({
      currencies: "",
      sizes: "",
      "account.holder": "",
      "account.shared": false,
    });
  });

  it("saves lists without empty lines, numbers as numbers and a filled group as an object", () => {
    const values = {
      currencies: " EUR\n\nUSD ",
      sizes: "10\n12",
      "account.holder": "Studio",
      "account.shared": false,
    };
    expect(itemData(nested, values)).toEqual({
      currencies: ["EUR", "USD"],
      sizes: [10, 12],
      account: { holder: "Studio", shared: false },
    });
  });

  it("leaves an empty list and an empty group out, so the default or nothing is saved", () => {
    const values = { currencies: "\n ", sizes: "", "account.holder": " ", "account.shared": false };
    expect(itemData(nested, values)).toEqual({});
    expect(listEntries(" a \n\n b")).toEqual(["a", "b"]);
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
