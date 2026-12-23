import type { Item, PluginScreenField } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { dataFields, itemData, itemShareLocales, itemTitle, settingsBody } from "./screen-form";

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
  it("draws each field with an input of its kind", () => {
    expect(dataFields(fields)).toEqual([
      { key: "question", label: "Question", kind: "text" },
      { key: "order", label: "Order", kind: "number" },
      { key: "featured", label: "Featured", kind: "check" },
      { key: "topic", label: "Topic", kind: "choice", choices: ["Delivery", "Other"] },
    ]);
  });

  it("leaves empty optional inputs out, and saves a box nobody ticked as no", () => {
    const values = { question: "Open?", order: 3, topic: "  ", unknown: "x" };
    expect(itemData(fields, values)).toEqual({ question: "Open?", order: 3, featured: false });
  });

  it("names an item by its first text field, else by its address", () => {
    expect(itemTitle(fields, item)).toBe("Do you deliver?");
    expect(itemTitle(fields, { ...item, data: {} })).toBe("delivery");
  });

  it("keeps settings the form does not show, and leaves an emptied one to its default", () => {
    const stored = { question: "Old", order: 1, extra: { nested: "x" } };
    const values = { ...stored, question: "", order: 4, featured: true, topic: "Other" };
    expect(settingsBody(fields, stored, values)).toEqual({
      extra: { nested: "x" },
      order: 4,
      featured: true,
      topic: "Other",
    });
  });
});

describe("photo inputs", () => {
  const photos: PluginScreenField[] = [
    { key: "title", label: "Title", kind: "text" },
    { key: "cover", label: "Cover photo", kind: "photo" },
    { key: "back", label: "Back", kind: "group", fields: [{ key: "photo", label: "Photo", kind: "photo" }] },
  ];

  it("draws a photo field with the media picker, also in a group", () => {
    expect(dataFields(photos).slice(1)).toEqual([
      { key: "cover", label: "Cover photo", kind: "photo" },
      {
        key: "back",
        label: "Back",
        kind: "group",
        optional: true,
        fields: [{ key: "photo", label: "Photo", kind: "photo" }],
      },
    ]);
  });

  it("saves the picked media id, and leaves a removed photo out", () => {
    const id = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
    expect(itemData(photos, { title: "Dawn", cover: id, back: { photo: id } })).toEqual({
      title: "Dawn",
      cover: id,
      back: { photo: id },
    });
    expect(itemData(photos, { title: "Dawn", cover: undefined, back: {} })).toEqual({ title: "Dawn" });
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

  it("draws a list as lines, or as ticks when it has choices, and a group with its own inputs", () => {
    const days = { key: "days", label: "Days", kind: "list", item: "choice", choices: ["Monday"] } as const;
    expect(dataFields([...nested, { ...days, choices: ["Monday"] }])).toMatchObject([
      { key: "currencies", kind: "lines" },
      { key: "sizes", kind: "lines" },
      { key: "account", kind: "group", fields: [{ kind: "text" }, { kind: "check" }] },
      { key: "days", kind: "ticks", choices: ["Monday"] },
    ]);
  });

  it("saves lists without empty lines, numbers as numbers and a filled group as an object", () => {
    const typed = {
      currencies: [" EUR", "", "USD "],
      sizes: ["10", "12", "x"],
      account: { holder: "Studio" },
    };
    expect(itemData(nested, typed)).toEqual({
      currencies: ["EUR", "USD"],
      // The app's own schema refuses the text, with a message.
      sizes: [10, 12, "x"],
      account: { holder: "Studio", shared: false },
    });
  });

  it("leaves an empty list and an empty group out, so the default or nothing is saved", () => {
    const typed = { currencies: ["", " "], sizes: [""], account: { holder: " ", shared: false } };
    expect(itemData(nested, typed)).toEqual({});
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
