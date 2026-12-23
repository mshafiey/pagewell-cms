import type { Menu } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { SourceContext } from "./part-source";
import { menuPart } from "./part-source-site";

const link = (label: string) => ({ label, target: { kind: "url" as const, href: "/" }, children: [] });
const menu = { items: [link("Home"), { ...link("Shop"), children: [link("Tea")] }] } as unknown as Menu;
const c = { locale: "en", main: "en" } as SourceContext;

describe("menuPart", () => {
  it("a moved link tells where it is then, so the panel stays on it (31.16)", () => {
    const top = menuPart("main", [1], menu, c).menuLink;
    expect(top?.move(-1)).toEqual({
      changes: [{ op: "move_menu_item", menu: "main", locale: "en", at: [1], to: [0] }],
      address: "menu:main.0",
    });
    expect(menuPart("main", [1, 0], menu, c).menuLink?.move(1).address).toBe("menu:main.1.1");
  });
});
