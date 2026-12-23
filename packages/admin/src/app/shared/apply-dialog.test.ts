import "@angular/compiler";
import type { SiteDraftPart, SiteDraftStep } from "@pagewell/schemas";
import { THROWN_AWAY_LABEL } from "@pagewell/schemas";
import { afterEach, describe, expect, it } from "vitest";
import { changeGroups, newestAiStep } from "./apply-dialog";
import { siteLocales } from "./site-languages";

const step = (label: string, keys: string[], more: Partial<SiteDraftStep> = {}) =>
  ({
    id: label,
    label,
    subject: null,
    changes: 1,
    keys,
    undone: false,
    viaAi: false,
    ...more,
  }) as SiteDraftStep;
const part = (key: string, state: SiteDraftPart["state"] = "changed", name?: string): SiteDraftPart => ({
  key,
  rev: "1",
  state,
  liveChanged: false,
  names: name ? [{ locale: "en", name }] : [],
});

const before = siteLocales();
afterEach(() => siteLocales.set(before));

describe("changeGroups", () => {
  it("names each waiting part once, as it is now, grouped by where visitors see it (31.25)", () => {
    const steps = [
      step("List added", ["list:L"]),
      step("Section removed", ["page:A"], { subject: "Cakes" }),
      step("Section added", ["page:A"], { subject: "Cakes" }),
      step("Page added", ["page:A", "menu:main:en"], { subject: "New page" }),
      step("Look changed", ["look"]),
    ];
    const parts = [
      part("look"),
      part("menu:main:en"),
      part("page:A", "new", "Cakes"),
      part("page:S", "removed", "Services"),
      part("list:L", "new", "Cakes"),
    ];
    expect(changeGroups({ steps, parts })).toEqual([
      { reach: "On every page", changes: ["Menu changed: Main menu (English)", "Look changed"] },
      { reach: "On some pages", changes: ["New page: Cakes", "Page removed: Services"] },
      { reach: "Lists, where they are shown", changes: ["New list: Cakes"] },
    ]);
  });

  it("names a page in the site's main language", () => {
    siteLocales.set(["fa", "en"]);
    const names = [
      { locale: "en" as const, name: "Services" },
      { locale: "fa" as const, name: "خدمات" },
    ];
    const parts = [{ ...part("page:S", "removed"), names }];
    expect(changeGroups({ steps: [], parts })[0]?.changes).toEqual(["Page removed: خدمات"]);
  });

  it("marks a part by your AI when its newest waiting step was the AI's; nothing before a throw-away counts", () => {
    const steps = [
      step("Words changed", ["page:A"], { viaAi: true }),
      step("Words changed", ["page:B"], { viaAi: true, undone: true }),
      step(THROWN_AWAY_LABEL, ["list:L"]),
      step("List added", ["list:L"], { viaAi: true }),
    ];
    const parts = [part("page:A", "changed", "About"), part("page:B", "changed", "Team"), part("list:L")];
    expect(changeGroups({ steps, parts })).toEqual([
      { reach: "On some pages", changes: ["Page changed: About (by your AI)", "Page changed: Team"] },
      { reach: "Lists, where they are shown", changes: ["List changed"] },
    ]);
  });

  it("names the theme (32.18)", () => {
    const line = (state: SiteDraftPart["state"]) =>
      changeGroups({ steps: [], parts: [part("theme", state)] })[0]?.changes;
    expect(line("new")).toEqual(["New theme"]);
    expect(line("changed")).toEqual(["Theme changed"]);
    expect(line("removed")).toEqual(["Theme removed"]);
  });

  it("with onlyAi lists every part the AI changed, a removed live page too; newestAiStep finds its newest step (31.20)", () => {
    const steps = [
      step("Words changed", ["page:A"]),
      step("Menu link removed", ["menu:main:en", "page:S"], { subject: "Services", viaAi: true }),
      step("Look changed", ["look"], { viaAi: true, undone: true }),
    ];
    const parts = [
      part("page:A", "changed", "About"),
      part("page:S", "removed", "Services"),
      part("menu:main:en"),
    ];
    const data = { steps, parts };
    expect(changeGroups(data, true)).toEqual([
      { reach: "On every page", changes: ["Menu changed: Main menu (English) (by your AI)"] },
      { reach: "On some pages", changes: ["Page removed: Services (by your AI)"] },
    ]);
    expect(newestAiStep(data)?.label).toBe("Menu link removed");
    expect(newestAiStep({ steps, parts: [part("page:A")] })).toBeUndefined();
  });
});
