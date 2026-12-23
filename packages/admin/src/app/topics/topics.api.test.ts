import type { Category } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { possibleParents, saveTerm } from "./topics.api";

const category = (id: string, parentId: string | null): Category => ({
  ...{ id, parentId, icon: null, color: null },
  translations: [{ locale: "en", name: id, slug: id.toLowerCase() }],
});
const all = [category("C", "B"), category("B", "A"), category("A", null), category("D", null)];
const ids = (list: Category[]) => list.map((c) => c.id);

describe("categories and tags", () => {
  it("a category never goes under itself or one of its own", () => {
    expect(ids(possibleParents(all, "A"))).toEqual(["D"]);
    expect(ids(possibleParents(all, "C"))).toEqual(["B", "A", "D"]);
    expect(ids(possibleParents(all, null))).toEqual(["C", "B", "A", "D"]);
  });

  /** A site with these categories; `sent` collects the writes. */
  function site(categories: Category[]) {
    const sent: string[] = [];
    const api = new Api(async (path, init) => {
      if (init.method === "GET") return Response.json(categories);
      sent.push(`${init.method} ${path}`);
      return Response.json({});
    });
    return { api, sent };
  }
  const input = { translations: [], parentId: null };

  it("a new one is made and a stored one is changed", async () => {
    const { api, sent } = site([category("A", null)]);
    expect(await saveTerm(api, "category", null, input)).toBeNull();
    expect(await saveTerm(api, "category", category("A", null), input)).toBeNull();
    expect(sent).toEqual(["POST /api/admin/categories", "PUT /api/admin/categories/A"]);
  });

  it("saves nothing over one that somebody changed meanwhile, also when only its parent moved", async () => {
    const { api, sent } = site([category("A", "D")]);
    expect(await saveTerm(api, "category", category("A", null), input)).toEqual(category("A", "D"));
    expect(sent).toEqual([]);
  });
});
