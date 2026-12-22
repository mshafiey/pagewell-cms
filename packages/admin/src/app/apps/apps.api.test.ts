import type { Item } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { listInbox, publishScreenItem, turnApp } from "./apps.api";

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

describe("an app's inbox", () => {
  it("asks for one status, and for the next page with the cursor of the last one", async () => {
    const paths: string[] = [];
    const api = new Api(async (path) => {
      paths.push(path);
      return Response.json({ items: [], nextCursor: null });
    });
    await listInbox(api, "desk", "idea", "new", null);
    await listInbox(api, "desk", "idea", "new", "2026-01-01T00:00:00.000Z|01J00000000000000000000001");
    const base = "/api/admin/plugins/desk/inbox/idea/entries?limit=50&status=new";
    expect(paths).toEqual([base, `${base}&cursor=2026-01-01T00%3A00%3A00.000Z%7C01J00000000000000000000001`]);
  });
});

describe("turning an app on or off", () => {
  it("sends only that app's switch, never the list of all apps", async () => {
    const calls: unknown[] = [];
    const api = new Api(async (path, init) => {
      calls.push([init.method, path, init.body]);
      return new Response(null, { status: 204 });
    });
    await turnApp(api, "notes", false);
    expect(calls).toEqual([["PUT", "/api/admin/plugins/notes", '{"on":false}']]);
  });
});
