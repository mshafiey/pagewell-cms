import type { Menu, MenuItem } from "@pagewell/schemas";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { categories, menus, pages, posts } from "../../db/schema/index.js";

const columns = { id: menus.id, key: menus.key, locale: menus.locale, items: menus.items };

const toMenu = (row: { id: string; key: string; locale: string; items: MenuItem[] | null }) =>
  ({ ...row, items: row.items ?? [] }) as Menu;

export async function listMenuRows(db: Db): Promise<Menu[]> {
  return (await db.select(columns).from(menus).orderBy(asc(menus.key), asc(menus.locale))).map(toMenu);
}

export async function findMenu(db: Db, id: string): Promise<Menu | undefined> {
  const [row] = await db.select(columns).from(menus).where(eq(menus.id, id));
  return row && toMenu(row);
}

/** False when a menu for this key and language exists (unique index). */
export async function insertMenu(db: Db, menu: Menu, updatedAt: string): Promise<boolean> {
  const rows = await db
    .insert(menus)
    .values({ ...menu, updatedAt })
    .onConflictDoNothing()
    .returning({ id: menus.id });
  return rows.length > 0;
}

export async function updateMenuItems(db: Db, id: string, items: MenuItem[], updatedAt: string) {
  await db.update(menus).set({ items, updatedAt }).where(eq(menus.id, id));
}

/** The ids (from `ids`) that exist as content of the given kind. One query. */
export async function existingTargetIds(
  db: Db,
  kind: "page" | "post" | "category",
  ids: string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  // Some hosted SQLite drivers allow 100 bound values per query.
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    // Pages have their own table (the old `posts.type = "page"` check never matched one). Trashed = gone.
    const rows =
      kind === "post"
        ? await db
            .select({ id: posts.id })
            .from(posts)
            .where(and(inArray(posts.id, chunk), eq(posts.type, "post"), isNull(posts.trashedAt)))
        : kind === "page"
          ? await db
              .select({ id: pages.id })
              .from(pages)
              .where(and(inArray(pages.id, chunk), isNull(pages.trashedAt)))
          : await db.select({ id: categories.id }).from(categories).where(inArray(categories.id, chunk));
    for (const row of rows) found.add(row.id);
  }
  return found;
}
