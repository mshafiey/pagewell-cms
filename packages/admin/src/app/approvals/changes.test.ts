import type { ApprovalItem, Category, MenuItem, Proposal } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { Api } from "../core/api";
import { readChanges, termChanges } from "./changes";

const A = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const B = "01JC8X2ZQ3V5W7Y9A1B3C5D7EA";
const AT = "2026-12-20T10:00:00.000Z";
const SEEN = "2026-12-20T11:00:00.000Z";
const suggestion = (kind: Proposal["kind"], data: unknown): ApprovalItem => ({
  type: "proposal",
  id: A,
  title: "",
  note: null,
  at: AT,
  proposal: { id: A, kind, data, updatedAt: SEEN } as Proposal,
});
/** Answers each address with its value and keeps the addresses that were read. */
function fakeApi(answers: Record<string, unknown>) {
  const read: string[] = [];
  const get = async (path: string) => {
    read.push(path);
    if (!(path in answers)) throw new Error("not found");
    return answers[path];
  };
  return { api: { get } as unknown as Api, read };
}
const named = (title: string) => ({ translations: [{ locale: "en", title, slug: "welcome" }] });

describe("what an item changes", () => {
  it("is compared by the server for a waiting page and for a change of a live post", async () => {
    const { api, read } = fakeApi({ [`approvals/page/${A}/changes`]: {}, [`proposals/${A}/changes`]: {} });
    await readChanges(api, { type: "page", id: A, title: "", note: null, at: AT });
    await readChanges(api, suggestion("post_change", { targetId: B, base: AT, title: "Hours" }));
    expect(read).toEqual([`approvals/page/${A}/changes`, `proposals/${A}/changes`]);
  });

  it("shows where every menu link goes, so a link that moved to another page is not hidden", async () => {
    const link = (id: string): MenuItem => ({ label: "Home", target: { kind: "page", id }, children: [] });
    const shop = { label: "Shop", target: { kind: "url" as const, href: "https://example.com" } };
    const data = {
      menuId: A,
      key: "main",
      locale: "en",
      before: [link(A)],
      items: [{ ...link(B), children: [shop] }],
    };
    const { api } = fakeApi({ [`pages/${A}`]: named("Welcome") });
    const { languages, updatedAt } = await readChanges(api, suggestion("menu", data));
    expect(updatedAt).toBe(SEEN);
    expect(languages[0]?.changes[0]).toMatchObject({
      before: ["Home → page: Welcome (welcome)"],
      after: [`Home → page: ${B}`, "– Shop → https://example.com"],
    });
  });

  it("names what a menu links to in the language of the menu", async () => {
    const names = (en: string, fa: string) => [
      { locale: "en", title: en, name: en, slug: "start" },
      { locale: "fa", title: fa, name: fa, slug: "shoroo" },
    ];
    const items = [
      { label: "1", target: { kind: "page", id: A }, children: [] },
      { label: "2", target: { kind: "category", id: B }, children: [] },
    ];
    const { api } = fakeApi({
      [`pages/${A}`]: { translations: names("Welcome", "خوش آمدید") },
      categories: [{ id: B, parentId: null, translations: names("Trips", "سفرها") }],
    });
    const data = { menuId: A, key: "main", locale: "fa", before: [], items };
    const { languages } = await readChanges(api, suggestion("menu", data));
    expect(languages[0]?.changes[0]?.after).toEqual(["1 → page: خوش آمدید (shoroo)", "2 → category: سفرها"]);
  });

  it("shows everything a new category holds, per language", () => {
    const parent = {
      id: B,
      parentId: null,
      icon: null,
      color: null,
      translations: [{ locale: "en", name: "Trips", slug: "trips" }],
    };
    const translations = [
      { locale: "en", name: "Asia", slug: "asia", description: "Far away" },
      { locale: "de", name: "Asien", slug: "asien" },
    ];
    const languages = termChanges({ parentId: B, icon: "leaf", color: "mint", translations }, [
      parent as Category,
    ]);
    expect(languages.map((l) => l.changes.map((c) => `${c.label}: ${c.after}`))).toEqual([
      ["Name: Asia", "Address: asia", "Description: Far away", "Inside: Trips", "Icon: leaf", "Color: mint"],
      ["Name: Asien", "Address: asien", "Inside: Trips", "Icon: leaf", "Color: mint"],
    ]);
  });
});
