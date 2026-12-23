import type { BlockEnvelope, Locale, PagePart, SiteChange } from "@pagewell/schemas";

/** A new section: its kind, its words in every language of the page, and whether visitors see it. */
export interface NewSection {
  id: string;
  type: string;
  data: Partial<Record<Locale, Record<string, unknown>>>;
  hidden?: boolean;
}

/** What can be done with a whole section (31.12). Each action is one change, so one step of Undo. */
export interface SectionSource {
  id: string;
  type: string;
  /** Visitors do not see it (32.13: a section has no look of its own; the theme gives it). */
  hidden: boolean;
  /** The list a list section shows. */
  listId?: string;
  first: boolean;
  last: boolean;
  move(by: -1 | 1): SiteChange[];
  remove(): SiteChange[];
  setHidden(hidden: boolean): SiteChange[];
  setList(id: string): SiteChange[];
  copy(id: string): SiteChange[];
  /** The new section takes this one's place. */
  replace(next: NewSection): SiteChange[];
}

type Place = { ids: string[]; i: number };

function moves(page: string, section: string, { ids, i }: Place) {
  return (by: -1 | 1): SiteChange[] => {
    const others = ids.filter((id) => id !== section);
    const to = i + by;
    if (to < 0 || to >= ids.length) return [];
    return [{ op: "move_section", page, section, after: to === 0 ? null : (others[to - 1] ?? null) }];
  };
}

/** A section of a page, the same in every language (31.11 pairs their ids). */
export function pageSection(
  section: string,
  pageId: string,
  page: PagePart,
  locale: Locale,
): SectionSource | undefined {
  const shown = page.translations.find((t) => t.locale === locale) ?? page.translations[0];
  const ids = shown?.blocks.map((b) => b.id) ?? [];
  const i = ids.indexOf(section);
  const block = shown?.blocks[i] as BlockEnvelope | undefined;
  if (!block) return undefined;
  const one = { op: "set_section", page: pageId, section } as const;
  const data = (id: string) =>
    Object.fromEntries(
      page.translations.map((t) => [
        t.locale,
        structuredClone(t.blocks.find((b) => b.id === id)?.data ?? {}),
      ]),
    );
  const add = (next: NewSection): SiteChange => ({
    op: "add_section",
    page: pageId,
    ...next,
    after: section,
  });
  const listId = (block.data as { listId?: unknown }).listId;
  const hidden = block.hidden === true;
  return {
    id: section,
    type: block.type,
    hidden,
    ...(typeof listId === "string" && { listId }),
    first: i === 0,
    last: i === ids.length - 1,
    move: moves(pageId, section, { ids, i }),
    remove: () => [{ op: "remove_section", page: pageId, section }],
    setHidden: (on) => [{ ...one, path: "hidden", ...(on && { value: true }) }],
    setList: (id) => [{ ...one, path: "data.listId", value: id }],
    // A copy is shown at once; a new kind in its place keeps whether it is hidden.
    copy: (id) => [add({ id, type: block.type, data: data(section) })],
    replace: (next) => [
      add({ ...next, ...(hidden && { hidden }) }),
      { op: "remove_section", page: pageId, section },
    ],
  };
}
