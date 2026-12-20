import type { PluginInfo } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { postFieldsApps } from "./post-fields.api";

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

describe("apps that add fields to posts", () => {
  it("lists only the apps that send a post form", () => {
    const fields = [{ key: "note", label: "Note", kind: "textarea" as const }];
    expect(postFieldsApps([app("off", null), app("fixes", { label: "Corrections", fields })])).toEqual([
      { plugin: "fixes", label: "Corrections", fields },
    ]);
  });
});
