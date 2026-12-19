import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, pages, users } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { createCategory } from "../taxonomy/taxonomy.service.js";
import { createMenu, listMenus, updateMenu } from "./menus.service.js";

const USER = "01J00000000000000000000001";
const MISSING = "01J0000000000000000000NOPE";
let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const author: Actor = { type: "user", userId: USER, role: "author" };
const aiOwner: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };
const audited = (action: string) => t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

beforeEach(async () => {
  t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "one", displayName: "One", createdAt: t.clock.now() });
});

describe("menus", () => {
  it("creates a menu with nested links, once per key and language", async () => {
    const category = await createCategory(t.deps, editor, {
      translations: [{ locale: "en", name: "C", slug: "c" }],
    });
    const items = [
      {
        label: "Home",
        target: { kind: "url" as const, href: "/" },
        children: [{ label: "C", target: { kind: "category" as const, id: category.id } }],
      },
    ];
    const menu = await createMenu(t.deps, editor, { key: "main", locale: "en", items });
    expect(await listMenus(t.deps, author)).toEqual([menu]);
    expect(await audited("menu.create")).toMatchObject([
      { targetId: menu.id, meta: { key: "main", locale: "en" } },
    ]);
    await expect(createMenu(t.deps, editor, { key: "main", locale: "en", items })).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("refuses links to missing or trashed content, and allows live pages", async () => {
    const menu = await createMenu(t.deps, editor, { key: "main", locale: "en", items: [] });
    const link = (kind: "page" | "post", id: string) => [{ label: "X", target: { kind, id }, children: [] }];
    for (const items of [link("page", MISSING), link("post", MISSING)]) {
      await expect(updateMenu(t.deps, editor, menu.id, { items })).rejects.toMatchObject({
        code: "validation",
      });
    }
    const at = t.clock.now();
    const page = { id: "01J00000000000000000000G01", authorId: USER, createdAt: at, updatedAt: at };
    await t.deps.db.insert(pages).values({ ...page, trashedAt: at });
    await expect(updateMenu(t.deps, editor, menu.id, { items: link("page", page.id) })).rejects.toMatchObject(
      {
        code: "validation",
      },
    );
    await t.deps.db.update(pages).set({ trashedAt: null });
    await expect(updateMenu(t.deps, editor, menu.id, { items: link("page", page.id) })).resolves.toBeTruthy();
    expect(await audited("menu.update")).toHaveLength(1);
  });

  it("normalizes labels in the menu's language", async () => {
    const items = [{ label: "يك", target: { kind: "url" as const, href: "/about" }, children: [] }];
    const menu = await createMenu(t.deps, editor, { key: "footer", locale: "fa", items });
    expect(menu.items[0]?.label).toBe("یک");
  });

  it("refuses the AI, even for the owner, and tells the live site on a write", async () => {
    await expect(createMenu(t.deps, aiOwner, { key: "ai", locale: "en", items: [] })).rejects.toMatchObject({
      code: "forbidden",
    });
    const seen: string[] = [];
    t.deps.hooks.on("site:changed", (e) => void seen.push(e.area));
    await createMenu(t.deps, editor, { key: "main", locale: "en", items: [] });
    expect(seen).toEqual(["menu"]);
  });
});
