import type { Menu, MenuItem } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { saveMenu } from "./menus.api";

const link = (label: string): MenuItem => ({ label, target: { kind: "url", href: "/en/" }, children: [] });
const menu = (label: string): Menu => ({ id: "M1", key: "main", locale: "en", items: [link(label)] });

/** A site with these menus; `sent` collects the writes. */
function site(menus: Menu[]) {
  const sent: string[] = [];
  const api = new Api(async (path, init) => {
    if (init.method === "GET") return Response.json(menus);
    sent.push(`${init.method} ${path}`);
    return Response.json({ ...menu(""), ...JSON.parse(String(init.body)) });
  });
  return { api, sent };
}
const top = { key: "main", locale: "en" as const };

describe("saving a menu", () => {
  it("changes the menu that is there", async () => {
    const { api, sent } = site([menu("Old")]);
    const { menus, saved } = await saveMenu(api, top, [menu("Old")], [link("New")]);
    expect(saved).toBe(true);
    expect(sent).toEqual(["PUT /api/admin/menus/M1"]);
    expect(menus).toEqual([menu("New")]);
  });

  it("makes the first menu of a place and language", async () => {
    const { api, sent } = site([menu("Top")]);
    const { menus } = await saveMenu(api, { key: "footer", locale: "en" }, [menu("Top")], [link("New")]);
    expect(sent).toEqual(["POST /api/admin/menus"]);
    expect(menus.map((m) => m.key)).toContain("footer");
  });

  it("saves nothing over a menu that somebody changed meanwhile", async () => {
    const { api, sent } = site([menu("Theirs")]);
    expect(await saveMenu(api, top, [menu("Old")], [link("Mine")])).toEqual({
      menus: [menu("Theirs")],
      saved: false,
    });
    expect(sent).toEqual([]);
  });
});
