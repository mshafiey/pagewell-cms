import { afterEach, describe, expect, it, vi } from "vitest";
import { editStart, lastEditPlace, rememberEditPlace } from "./edit-place";

// Node 22 has no storage of its own; the browser does.
const kept = new Map<string, string>();
vi.stubGlobal("sessionStorage", {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
  clear: () => kept.clear(),
});

describe("the editor's last place (31.24 S9)", () => {
  afterEach(() => sessionStorage.clear());

  it("is the page and language shown last", () => {
    expect(lastEditPlace()).toBeNull();
    rememberEditPlace({ page: "P1", lang: "fa" });
    expect(lastEditPlace()).toEqual({ page: "P1", lang: "fa" });
  });

  it("ignores what it did not write", () => {
    sessionStorage.setItem("pw-edit-place", "{broken");
    expect(lastEditPlace()).toBeNull();
    sessionStorage.setItem("pw-edit-place", JSON.stringify({ page: 3 }));
    expect(lastEditPlace()).toBeNull();
  });
});

describe("where the editor opens", () => {
  const query = (q: Record<string, string>) => ({ get: (n: string) => q[n] ?? null });
  afterEach(() => sessionStorage.clear());

  it("the address first, then the last place, then the front page", () => {
    expect(editStart(query({}), ["en", "fa"])).toEqual({ page: "front", lang: undefined });
    rememberEditPlace({ page: "P1", lang: "fa" });
    expect(editStart(query({}), ["en", "fa"])).toEqual({ page: "P1", lang: "fa" });
    expect(editStart(query({ page: "P2" }), ["en", "fa"])).toEqual({ page: "P2", lang: undefined });
    expect(editStart(query({ page: "P2", lang: "xx" }), ["en", "fa"]).lang).toBeUndefined();
  });
});
