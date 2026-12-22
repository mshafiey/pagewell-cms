import type { Page, SiteDraftPart, SiteDraftStep } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { nextRedo, pageChoices, partLabel, stepLabel } from "./site-parts";

const ABOUT = "01JAAAAAAAAAAAAAAAAAAAAAA1";
const TEAM = "01JAAAAAAAAAAAAAAAAAAAAAA2";
const HOME = "01JAAAAAAAAAAAAAAAAAAAAAA3";

const part = (key: string, state: SiteDraftPart["state"], name?: string): SiteDraftPart => ({
  key,
  state,
  rev: "R1",
  liveChanged: false,
  names: name ? [{ locale: "en", name }] : [],
});
const live = (id: string, title: string, isHome = false) =>
  ({ id, isHome, translations: [{ locale: "en", title }] }) as unknown as Page;
const step = (id: string, undone: boolean) =>
  ({ id, undone, label: "Menu changed", subject: null, viaAi: false }) as unknown as SiteDraftStep;

describe("a changed part in words", () => {
  it("names the kind and the thing", () => {
    expect(partLabel(part("menu:main:en", "changed"), "en", "en")).toBe('Menu "main", English');
    expect(partLabel(part("theme", "new"), "en")).toBe("Theme");
    expect(partLabel(part(`list:${TEAM}`, "new", "Prices"), "en")).toBe("List: Prices");
  });

  it("falls back to another language when the page has no name in this one", () => {
    expect(partLabel(part(`page:${ABOUT}`, "changed", "About"), "fa")).toBe("Page: About");
  });
});

describe("the pages to choose from", () => {
  it("are the front page, the live ones by their new names, and the new ones", () => {
    const pages = [live(HOME, "Home", true), live(ABOUT, "About")];
    const parts = [part(`page:${ABOUT}`, "changed", "About us"), part(`page:${TEAM}`, "new", "Team")];
    expect(pageChoices(pages, parts, "en")).toEqual([
      { id: "front", name: "Front page" },
      { id: ABOUT, name: "About us" },
      { id: TEAM, name: "Team" },
    ]);
  });

  it("leave out a page the change removes", () => {
    const parts = [part(`page:${ABOUT}`, "removed", "About")];
    expect(pageChoices([live(ABOUT, "About")], parts, "en").map((c) => c.id)).toEqual(["front"]);
  });
});

describe("the steps", () => {
  it("redo the oldest undone one first", () => {
    expect(nextRedo([step("S3", true), step("S2", true), step("S1", false)])?.id).toBe("S2");
  });

  it("say what changed and that the AI did it", () => {
    expect(stepLabel({ ...step("S1", false), subject: "Main", viaAi: true })).toBe(
      "Menu changed: Main (by your AI)",
    );
  });
});
