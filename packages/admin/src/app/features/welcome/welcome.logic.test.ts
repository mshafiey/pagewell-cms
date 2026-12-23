import { SiteSetupInputSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import {
  type Answers,
  LOOK_LATER,
  menuOf,
  stepDone,
  summary,
  TYPES,
  toggleLocale,
  toInput,
} from "./welcome.logic";

const answers = (over: Partial<Answers> = {}): Answers => ({
  name: "The Riverside Post",
  locales: ["en", "fa"],
  type: "company",
  samples: false,
  ...over,
});

describe("welcome logic", () => {
  it("needs a name and a language before the first step continues", () => {
    expect(stepDone(0, answers())).toBe(true);
    expect(stepDone(0, answers({ name: "  " }))).toBe(false);
    expect(stepDone(0, answers({ locales: [] }))).toBe(false);
    expect(stepDone(1, answers({ name: "" }))).toBe(true);
  });

  it("toggles languages in the order picked and keeps the last one", () => {
    expect(toggleLocale(["en"], "fa")).toEqual(["en", "fa"]);
    expect(toggleLocale(["fa", "en"], "fa")).toEqual(["en"]);
    expect(toggleLocale(["en"], "en")).toEqual(["en"]);
  });

  it("offers the kinds of site the core knows", () => {
    expect(TYPES.map((t) => t.id)).toEqual(["blog", "company"]);
  });

  it("summarizes the starting pages and menu, or the sample site", () => {
    expect(menuOf("company")).toEqual(["Home", "Services", "About", "Contact"]);
    const rows = summary(answers());
    expect(rows.map((r) => r.name)).toEqual(["Content", "Pages", "Menu", "Look", "Languages"]);
    expect(rows[2]?.value).toBe("Home · Services · About · Contact");
    expect(rows[3]?.value).toBe(LOOK_LATER);
    expect(rows[4]?.value).toBe("English, Persian");
    expect(summary(answers({ samples: true }))[0]?.value).toBe("Sample posts, categories and photos");
  });

  it("sends input the API accepts, with the name trimmed", () => {
    const input = toInput(answers({ name: "  Harbor  ", type: "blog", samples: true }));
    expect(input.name).toBe("Harbor");
    expect(SiteSetupInputSchema.safeParse(input).success).toBe(true);
  });
});
