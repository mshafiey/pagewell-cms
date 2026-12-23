import type { Menu, MenuItem, MenuTarget } from "@pagewell/schemas";

/** One link of the menu on the screen: a main link, or one under the main link above it. */
export type MenuRow = { label: string; target: MenuTarget; under: boolean };

type Link = Pick<MenuItem, "label" | "target">;

export const rowsOf = (items: readonly MenuItem[]): MenuRow[] =>
  items.flatMap((item) => [
    { label: item.label, target: item.target, under: false },
    ...item.children.map(({ label, target }) => ({ label, target, under: true })),
  ]);

export function itemsOf(rows: readonly MenuRow[]): MenuItem[] {
  const items: MenuItem[] = [];
  for (const { label, target, under } of rows) {
    const link: Link = { label: label.trim(), target };
    const parent = items.at(-1);
    if (under && parent) parent.children.push(link);
    else items.push({ ...link, children: [] });
  }
  return items;
}

/** The rows that move together: a main link with the ones under it, or one link under it. */
function blockEnd(rows: readonly MenuRow[], at: number): number {
  if (rows[at]?.under) return at + 1;
  let end = at + 1;
  while (rows[end]?.under) end++;
  return end;
}

/** Where the block before this one starts; -1 when nothing is before it. */
function blockBefore(rows: readonly MenuRow[], at: number): number {
  let start = at - 1;
  // A link under the first main link cannot go above it.
  if (rows[at]?.under) return start > 0 ? start : -1;
  while (rows[start]?.under) start--;
  return start;
}

const swap = (rows: readonly MenuRow[], first: number, second: number, end: number) => [
  ...rows.slice(0, first),
  ...rows.slice(second, end),
  ...rows.slice(first, second),
  ...rows.slice(end),
];

/** The rows with this link one place higher (its own links go with it), or null when it is the first. */
export function movedUp(rows: readonly MenuRow[], at: number): MenuRow[] | null {
  const before = blockBefore(rows, at);
  return before < 0 ? null : swap(rows, before, at, blockEnd(rows, at));
}

export function movedDown(rows: readonly MenuRow[], at: number): MenuRow[] | null {
  const next = blockEnd(rows, at);
  if (next >= rows.length) return null;
  // The last link under one main link goes under the next main link.
  return swap(rows, at, next, rows[at]?.under ? next + 1 : blockEnd(rows, next));
}

/** Two levels only: a link with links under it, and the first one, stay main links. */
export const canGoUnder = (rows: readonly MenuRow[], at: number): boolean =>
  at > 0 && !rows[at]?.under && !rows[at + 1]?.under;

export const putUnder = (rows: readonly MenuRow[], at: number): MenuRow[] =>
  rows.map((row, i) => (i === at ? { ...row, under: true } : row));

/** A main link again, after the last link of the group it was in. */
export function madeMain(rows: readonly MenuRow[], at: number): MenuRow[] {
  let end = at + 1;
  while (rows[end]?.under) end++;
  const row = rows[at];
  if (!row) return [...rows];
  return [...rows.slice(0, at), ...rows.slice(at + 1, end), { ...row, under: false }, ...rows.slice(end)];
}

/** Without this link and the ones under it. */
export const without = (rows: readonly MenuRow[], at: number): MenuRow[] => [
  ...rows.slice(0, at),
  ...rows.slice(blockEnd(rows, at)),
];

/** The place of each row in the menu that is sent, like `items.0.children.1`: the server names problems by it. */
export function pathsOf(rows: readonly MenuRow[]): string[] {
  let main = -1;
  let child = 0;
  return rows.map(({ under }) => {
    if (under && main >= 0) return `items.${main}.children.${child++}`;
    main++;
    child = 0;
    return `items.${main}`;
  });
}

export const findMenu = (menus: readonly Menu[], key: string, locale: string): Menu | undefined =>
  menus.find((m) => m.key === key && m.locale === locale);
