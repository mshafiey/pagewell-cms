import type { Page, SiteDraftPart } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { checkGroups } from "./check-groups";

const live = [{ id: "P1", translations: [{ locale: "en" }, { locale: "fa" }] }] as Page[];
const changed = (id: string, ...locales: string[]) =>
  ({ key: `page:${id}`, names: locales.map((locale) => ({ locale, name: "New" })) }) as SiteDraftPart;
const item = (id: string) => ({ id, name: "Name", note: "What is wrong." });
const fixes = (answer: Parameters<typeof checkGroups>[0], parts: SiteDraftPart[] = []) =>
  checkGroups(answer, live, parts, "en").flatMap((g) => g.items.map((i) => i.fix));

describe("checkGroups", () => {
  it("leaves out a language with nothing to look at", () => {
    const groups = checkGroups({ en: [], fa: [item("P1")] }, live, [], "en");
    expect(groups.map((g) => g.locale)).toEqual(["fa"]);
  });

  it("sends a page of this language to the menu, and only the page can be shown", () => {
    const [group] = checkGroups({ en: [item("P1"), item("L1")] }, live, [], "en");
    expect(group?.items.map((i) => i.canShow)).toEqual([true, false]);
    expect(group?.items[0]?.fix).toContain("menu");
    expect(group?.items[1]?.fix).toContain("list");
  });

  it("asks for a home page when the site has none", () => {
    const [group] = checkGroups({ en: [item("home")] }, live, [], "en");
    expect(group?.items[0]).toMatchObject({
      canShow: false,
      fix: expect.stringContaining("as the home page"),
    });
  });

  it("asks for the missing language of a page that is new in the preview", () => {
    expect(fixes({ fa: [item("P2")] }, [changed("P2", "en")])).toEqual([
      "Ask your AI assistant to write this page in Persian.",
    ]);
  });

  it("offers no preview of a page that is not in this language", () => {
    const answer = { en: [item("P2")], fa: [item("P2")] };
    const groups = checkGroups(answer, live, [changed("P2", "en")], "en");
    expect(groups.map((g) => g.items[0]?.canShow)).toEqual([true, false]);
  });

  it("goes by the changed page, not the live one", () => {
    expect(fixes({ fa: [item("P1")] }, [changed("P1", "en")])[0]).toContain("in Persian");
  });
});
