import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { emptyTrash, listTrash } from "./posts.api";

function recorded(answers: unknown[]) {
  const calls: string[] = [];
  const api = new Api(async (path, init) => {
    calls.push(`${init.method} ${path.replace("/api/admin/", "")}`);
    return Response.json(answers.shift());
  });
  return { api, calls };
}

describe("the trash of posts", () => {
  it("is emptied in as many calls as the server needs", async () => {
    const { api, calls } = recorded([
      { deleted: 90, more: true },
      { deleted: 3, more: false },
    ]);
    await emptyTrash(api);
    expect(calls).toEqual(["DELETE posts/trash", "DELETE posts/trash"]);
  });

  it("is listed apart from the other posts, page by page", async () => {
    const { api, calls } = recorded([{ items: [], nextCursor: null }]);
    await listTrash(api, "2026-01-01T00:00:00.000Z|A");
    expect(calls).toEqual(["GET posts?limit=50&trashed=true&cursor=2026-01-01T00%3A00%3A00.000Z%7CA"]);
  });
});
