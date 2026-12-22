import type { Item } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { publishScreenItem, turnApp } from "./apps.api";

describe("an item of an app's screen", () => {
  it("is made live as the version on the screen", async () => {
    const calls: unknown[] = [];
    const api = new Api(async (path, init) => {
      calls.push([init.method, path, JSON.parse(String(init.body))]);
      return Response.json({});
    });
    const item = { id: "01J00000000000000000000001", updatedAt: "2026-01-01T00:00:00.000Z" } as Item;
    await publishScreenItem(api, "faq", "questions", item);
    const path = "/api/admin/plugins/faq/screens/questions/items/01J00000000000000000000001/publish";
    expect(calls).toEqual([["POST", path, { baseRevision: item.updatedAt }]]);
  });
});

/** The admin API of a site with these apps; records what was saved. */
function siteWith(plugins: Record<string, string>) {
  const saved: unknown[] = [];
  const api = new Api(async (_path, init) => {
    if (init.method === "PUT") saved.push(JSON.parse(String(init.body)));
    return Response.json({ version: "1", settings: { siteName: [], plugins } });
  });
  return { api, saved };
}

describe("turning an app on or off", () => {
  it("sends every other app back unchanged, and no other setting", async () => {
    const { api, saved } = siteWith({ counter: "on", forms: "trial" });
    await turnApp(api, "notes", true);
    await turnApp(api, "counter", false);
    expect(saved).toEqual([
      { plugins: { counter: "on", forms: "trial", notes: "on" } },
      { plugins: { counter: "off", forms: "trial" } },
    ]);
  });
});
