import { describe, expect, it } from "vitest";
import { CONSENT_SCRIPT } from "./consent-script.js";

type El = { tag: string; className: string; textContent: string; hidden?: boolean; src?: string; kids: El[] };

/** Runs the script on a page that only records what the script adds to it. The clicks are in the e2e test. */
function run(page: { id?: string; lang?: string; saved?: string; savedFor?: string; savedAt?: number }) {
  const added: El[] = [];
  const element = (tag: string) => {
    const el: El = { tag, className: "", textContent: "", kids: [] };
    return Object.assign(el, {
      append: (...kids: El[]) => el.kids.push(...kids),
      addEventListener() {},
      setAttribute() {},
    });
  };
  const parent = { append: (...els: El[]) => added.push(...els) };
  const document = {
    currentScript: { dataset: { measurementId: page.id ?? "G-ABC123XYZ9" } },
    documentElement: { lang: page.lang ?? "en" },
    querySelector: () => null,
    createElement: element,
    head: parent,
    body: parent,
  };
  const location = { hostname: "example.com" };
  const window = { addEventListener() {} };
  const localStorage = {
    getItem: () =>
      page.saved ? `${page.saved} ${page.savedFor ?? "G-ABC123XYZ9"} ${page.savedAt ?? Date.now()}` : null,
  };
  new Function("document", "window", "location", "localStorage", CONSENT_SCRIPT)(
    document,
    window,
    location,
    localStorage,
  );
  const google = added.filter((el) => el.tag === "script").map((el) => el.src);
  const box = added.find((el) => el.className === "pw-consent");
  const change = added.find((el) => el.className === "pw-consent-change");
  return { added, google, box, change };
}

describe("the consent script", () => {
  it("asks a new visitor and loads nothing from Google", () => {
    const { google, box, change } = run({});
    expect(google).toEqual([]);
    expect(box?.kids.map((el) => el.tag)).toEqual(["p", "button", "button"]);
    expect(change?.hidden).toBe(true);
  });

  it.each([
    ["en", "Yes, allow"],
    ["fa", "بله، اجازه می‌دهم"],
    ["de", "Ja, erlauben"],
    ["xx", "Yes, allow"],
  ])("asks in the language of the page: %s", (lang, yes) => {
    expect(run({ lang }).box?.kids[1]?.textContent).toBe(yes);
  });

  it("does not ask again after an answer, and loads Google only after a yes", () => {
    const yes = run({ saved: "yes" });
    expect(yes.box).toBeUndefined();
    expect(yes.google).toEqual(["https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ9"]);
    const no = run({ saved: "no" });
    expect(no.box).toBeUndefined();
    expect(no.google).toEqual([]);
    expect(no.change).toBeDefined();
  });

  it("asks again after a year, or when the measurement id changed", () => {
    const day = 24 * 60 * 60 * 1000;
    for (const page of [{ savedAt: Date.now() - 366 * day }, { savedFor: "G-OLD123" }]) {
      const { google, box } = run({ saved: "yes", ...page });
      expect(google).toEqual([]);
      expect(box).toBeDefined();
    }
  });

  it("does nothing with a bad measurement id", () => {
    expect(run({ id: "G-1&x=//evil.example", saved: "yes" }).added).toEqual([]);
  });

  it("uses only logical CSS properties, so it fits right-to-left pages", () => {
    expect(CONSENT_SCRIPT).not.toMatch(/\b(left|right)\b\s*:|(margin|padding|border)-(left|right)/);
  });
});
