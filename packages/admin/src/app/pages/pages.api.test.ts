import type { Page } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { readHomePage } from "./pages.api";

const page = (title: string, isHome: boolean) => ({ isHome, translations: [{ title }] }) as Page;

function answering(...lists: { items: Page[]; nextCursor: string | null }[]) {
  const calls: string[] = [];
  const api = new Api(async (path) => {
    calls.push(path);
    return Response.json(lists.shift());
  });
  return { api, calls };
}

describe("the home page of the site", () => {
  it("is found among the live pages, also after the first part of the list", async () => {
    const { api, calls } = answering(
      { items: [page("About", false)], nextCursor: "a|b" },
      { items: [page("Welcome", true)], nextCursor: "c|d" },
    );
    expect(await readHomePage(api)).toEqual({ title: "Welcome" });
    expect(calls).toEqual([
      "/api/admin/pages?limit=50&status=published",
      "/api/admin/pages?limit=50&status=published&cursor=a%7Cb",
    ]);
  });

  it("is null when no live page is the home page", async () => {
    const { api } = answering({ items: [page("About", false)], nextCursor: null });
    expect(await readHomePage(api)).toBeNull();
  });
});
