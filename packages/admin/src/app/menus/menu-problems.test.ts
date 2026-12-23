import { describe, expect, it } from "vitest";
import { missingIn, readyRows, refusedIn } from "./menu-problems";
import type { MenuRow } from "./menu-rows";

const row = (label: string, href: string, under = false): MenuRow => ({
  label,
  target: { kind: "url", href },
  under,
});

describe("the problems of a menu", () => {
  it("are missing words and an address that is none, at their own link", () => {
    expect(missingIn([row("Shop", "example.com"), row(" ", "not an address", true)])).toEqual({
      1: { label: "Write the words visitors tap.", target: "This is not an address." },
    });
  });

  it("include an address that a person only started", () => {
    expect(missingIn([row("Shop", "")])).toEqual({ 0: { target: "This is not an address." } });
  });

  it("from the server go to the link they are about", () => {
    const rows = [row("A", "/a/"), row("b", "/b/", true), row("C", "/c/")];
    const fields = { "items.0.children.0.label": ["Too long"], "items.1.target.href": ["Invalid URL"] };
    expect(refusedIn(rows, fields)).toEqual({ 1: { label: "Too long" }, 2: { target: "Invalid URL" } });
  });
});

it("a typed web address gets its https", () => {
  expect(readyRows([row("Shop", "example.com/shop")])[0]?.target).toEqual({
    kind: "url",
    href: "https://example.com/shop",
  });
});
