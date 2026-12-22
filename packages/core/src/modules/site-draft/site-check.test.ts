import { describe, expect, it } from "vitest";
import {
  EMPTY_LIST,
  menuPageIds,
  NO_HOME,
  NO_MENU_LINK,
  NOT_IN_LANGUAGE,
  siteChecks,
  UNUSED_LIST,
} from "./site-check.js";

// One Check for the editor and the AI.
describe("siteChecks", () => {
  const lists = [
    { id: "l1", name: "Prices", entries: 0, used: true },
    { id: "l2", name: "Team", entries: 3, used: false },
    { id: "l3", name: "FAQ", entries: 2, used: true },
  ];
  const pages = [
    { id: "home", name: "Home", isHome: true },
    { id: "p1", name: "About", isHome: false },
    { id: "p2", name: "تماس", isHome: false },
  ];

  it("names empty and unused lists and pages no menu link opens; the home page needs none", () => {
    const menu = menuPageIds([
      { target: { kind: "url" }, children: [{ target: { kind: "page", id: "p1" } }] },
    ]);
    expect(siteChecks(lists, pages, menu)).toEqual([
      { id: "l1", name: "Prices", note: EMPTY_LIST },
      { id: "l2", name: "Team", note: UNUSED_LIST },
      { id: "p2", name: "تماس", note: NO_MENU_LINK },
    ]);
  });

  it("says that no page is the home page, also on a website without pages", () => {
    expect(siteChecks([], [], null)).toEqual([NO_HOME]);
    expect(siteChecks([], pages.slice(1), null)).toEqual([NO_HOME]);
  });

  it("names a home page that is not in the language yet", () => {
    const home = { id: "home", name: "Home", isHome: true, missing: true };
    expect(siteChecks([], [home], new Set())).toEqual([{ id: "home", name: "Home", note: NOT_IN_LANGUAGE }]);
  });

  it("says nothing about pages when the menus could not be read", () => {
    expect(siteChecks([], pages, null)).toEqual([]);
  });

  it("names a page not in the language yet, even while the menus cannot be read", () => {
    const late = [...pages, { id: "p3", name: "About", isHome: false, missing: true }];
    expect(siteChecks([], late, null)).toEqual([{ id: "p3", name: "About", note: NOT_IN_LANGUAGE }]);
  });
});
