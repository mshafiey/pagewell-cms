import type { PluginInfo } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { perLocaleData, perLocaleValues, postFieldsApps } from "./post-fields.api";

const app = (id: string, postFields: PluginInfo["postFields"]): PluginInfo => ({
  id,
  about: { name: id, what: "An app.", adds: "fields.", icon: "grid" },
  version: "1.0.0",
  plan: "free",
  status: postFields ? "on" : "off",
  admin: [],
  screens: [],
  settings: [],
  inboxes: [],
  postFields,
});

const fields = [
  { key: "note", label: "Note", kind: "textarea" as const },
  { key: "major", label: "Major", kind: "checkbox" as const },
];

describe("apps that add fields to posts", () => {
  it("lists only the apps that send a post form", () => {
    const form = { label: "Corrections", fields, perLocale: false };
    expect(postFieldsApps([app("off", null), app("fixes", form)])).toEqual([
      { plugin: "fixes", label: "Corrections", fields, perLocale: false },
    ]);
  });

  it("fills one form per translation from the saved per-language value, empty where none", () => {
    const saved = { en: { note: "Date fixed.", major: true } };
    expect(perLocaleValues(fields, saved, ["en", "fa"])).toEqual({
      en: { note: "Date fixed.", major: true },
      fa: { note: "", major: false },
    });
  });

  it("saves each translation's value and leaves out a translation with every input empty", () => {
    const values = { en: { note: "", major: false }, fa: { note: "تاریخ درست شد.", major: false } };
    expect(perLocaleData(fields, values)).toEqual({ fa: { note: "تاریخ درست شد.", major: false } });
  });
});
