import "@angular/compiler";
import { pageColours, SETS } from "@pagewell/render";
import type { Look } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { modeLook } from "./look-tabs";

const old = { base: "cream", accent: "#b4532a", font: "modern", size: "md", corners: "soft" } as Look;

describe("modeLook", () => {
  it("dark works on a look without a colour set: it gets the set the tab shows", () => {
    const dark = { ...old, ...modeLook(old, "dark") } as Look;
    expect(dark).toMatchObject({ mode: "dark", set: "mono", accent: "#b4532a" });
    expect(pageColours(dark).bg).toBe(SETS.mono.dark.bg);
  });

  it("keeps the set and moves its own accent with the mode", () => {
    const sea = { ...old, set: "sea", mode: "light", accent: SETS.sea.light.accent } as Look;
    expect(modeLook(sea, "dark")).toEqual({ mode: "dark", accent: SETS.sea.dark.accent });
  });
});
