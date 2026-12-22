import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { goBack, keepMine, readLivePages, readPreview, redoStep, throwAway, undoStep } from "./website.api";

function recorded(answer: (path: string) => unknown = () => ({})) {
  const calls: unknown[][] = [];
  const api = new Api(async (path, init) => {
    calls.push([init.method, path.replace("/api/admin/", ""), init.body && JSON.parse(String(init.body))]);
    return Response.json(answer(path));
  });
  return { api, calls };
}

describe("the website preview calls of the admin", () => {
  it("name the step or the part the person saw", async () => {
    const { api, calls } = recorded();
    await readPreview(api, "front", "fa");
    await undoStep(api, "S1");
    await redoStep(api, "S1");
    await throwAway(api, "theme");
    await throwAway(api);
    await keepMine(api, "look");
    await goBack(api, "A1");
    expect(calls).toEqual([
      ["GET", "site-draft/preview?page=front&locale=fa", undefined],
      ["POST", "site-draft/undo", { step: "S1" }],
      ["POST", "site-draft/redo", { step: "S1" }],
      ["POST", "site-draft/throw-away", { key: "theme" }],
      ["POST", "site-draft/throw-away", {}],
      ["POST", "site-draft/keep", { key: "look" }],
      ["POST", "site-draft/go-back", { applied: "A1" }],
    ]);
  });

  it("read the live pages of every part of the list", async () => {
    const { api } = recorded((path) =>
      path.includes("cursor=next")
        ? { items: [{ id: "P3", status: "published" }], nextCursor: null }
        : {
            items: [
              { id: "P1", status: "published" },
              { id: "P2", status: "draft" },
            ],
            nextCursor: "next",
          },
    );
    expect((await readLivePages(api)).map((page) => page.id)).toEqual(["P1", "P3"]);
  });
});
