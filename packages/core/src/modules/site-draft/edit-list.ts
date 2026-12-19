import {
  LIST_ENTRIES_MAX,
  LIST_NAME_MAX,
  type List,
  type ListType,
  type Locale,
  listMainField,
  type SiteChange,
} from "@pagewell/schemas";
import { placeAfter, refuse } from "./edit.js";
import type { LoadedPart } from "./parts.js";

export type ListChange = Extract<SiteChange, { list: string } | { op: "add_list" }>;
type Change<Op extends ListChange["op"]> = Extract<ListChange, { op: Op }>;

// While it is edited a list is loose: the words depend on its type, and `ListSchema` checks the result.
type Words = { locale: Locale; [field: string]: string | undefined };
type Entry = { id: string; hidden?: true; texts: Words[] } & Record<string, unknown>;
export type ListDraft = { type: ListType; off?: true; texts: Words[]; entries: Entry[] };
type Result = { data: List | null; subject: string | null };

/** Words laid over the ones there are: an empty one goes away, and so does a language without words. */
function setWords(texts: Words[], change: Partial<Record<Locale, Record<string, string>>>): Words[] {
  const locales = new Set([...texts.map((t) => t.locale), ...(Object.keys(change) as Locale[])]);
  return [...locales].flatMap((locale) => {
    const words = { ...texts.find((t) => t.locale === locale), ...change[locale] };
    const kept = Object.entries(words).filter(([field, word]) => field !== "locale" && word?.trim());
    return kept.length > 0 ? [{ ...Object.fromEntries(kept), locale }] : [];
  });
}

const firstWord = (texts: Words[], field: string) => texts.find((t) => t[field])?.[field] ?? null;
const listName = (list: ListDraft) => firstWord(list.texts, "name");

/** The fields that are the same in every language: null empties one, left out keeps it. */
function setFields(entry: Entry, { mediaId, target, email, stars }: Change<"set_list_entry">): Entry {
  const sent = Object.entries({ mediaId, target, email, stars }).filter(([, value]) => value !== undefined);
  return Object.fromEntries(
    Object.entries({ ...entry, ...Object.fromEntries(sent) }).filter(([, value]) => value !== null),
  ) as Entry;
}

function setHidden(entry: Entry, hidden: boolean): Entry {
  const { hidden: _, ...shown } = entry;
  return (hidden ? { ...shown, hidden: true } : shown) as Entry;
}

/** What is left of an emoji that was cut in two. */
const HALF_CHAR = /[\uD800-\uDBFF]$/;

/** A name for the copy that is right in every language: "Our menu" → "Our menu 2". */
const copyName = (texts: Words[]) =>
  texts.map((t) =>
    t.name ? { ...t, name: `${t.name.slice(0, LIST_NAME_MAX - 2).replace(HALF_CHAR, "")} 2` } : t,
  );

type EntryChange = Exclude<
  ListChange,
  Change<"add_list" | "set_list" | "hide_list" | "copy_list" | "remove_list">
>;

/** The entries after one change, and the entry it was about. */
function editEntries(entries: Entry[], change: EntryChange, newId: string, i: number) {
  const put = (list: Entry[], entry: Entry, after: string | null | undefined) =>
    placeAfter(list, entry, after) ?? refuse(i, "There is no such entry to put it after");
  const addable = (id: string) => {
    if (entries.some((e) => e.id === id)) refuse(i, "An entry with this id exists already");
    if (entries.length >= LIST_ENTRIES_MAX) refuse(i, `A list holds at most ${LIST_ENTRIES_MAX} entries`);
  };
  if (change.op === "add_list_entry") {
    addable(newId);
    const blank: Entry = { id: newId, texts: setWords([], change.texts) };
    const entry = setFields(blank, { ...change, op: "set_list_entry", entry: newId });
    return { entries: put(entries, entry, change.after), entry };
  }
  const entry =
    entries.find((e) => e.id === change.entry) ?? refuse(i, "There is no such entry in this list");
  const others = entries.filter((e) => e !== entry);
  const replace = (next: Entry) => ({ entries: entries.map((e) => (e === entry ? next : e)), entry: next });
  switch (change.op) {
    case "set_list_entry":
      return replace({ ...setFields(entry, change), texts: setWords(entry.texts, change.texts ?? {}) });
    case "hide_list_entry":
      return replace(setHidden(entry, change.hidden));
    case "copy_list_entry":
      addable(newId);
      return { entries: put(entries, { ...entry, id: newId }, entry.id), entry };
    case "move_list_entry":
      return { entries: put(others, entry, change.after), entry };
    case "remove_list_entry":
      return { entries: others, entry };
  }
}

/** A new list: an empty one, or a copy of `source`. */
function createList(
  part: LoadedPart,
  change: Change<"add_list" | "copy_list">,
  source: ListDraft | null,
  i: number,
) {
  if (part.data !== null || part.rev !== "") return refuse(i, "A list with this id exists already");
  if (change.op === "add_list") {
    return { type: change.type, texts: setWords([], change.texts), entries: [] };
  }
  const list = source ?? refuse(i, "There is no such list");
  return { ...list, texts: copyName(list.texts) };
}

/** One change of a list. `source`: the list that `copy_list` copies, as the preview shows it. */
export function editList(
  part: LoadedPart,
  change: ListChange & { newId: string },
  source: ListDraft | null,
  i: number,
): Result {
  const done = (list: ListDraft, subject = listName(list)): Result => ({
    data: list as unknown as List,
    subject,
  });
  if (change.op === "add_list" || change.op === "copy_list") {
    return done(createList(part, change, source, i));
  }
  const list = (part.data as ListDraft | null) ?? refuse(i, "There is no such list");
  if (change.op === "remove_list") return { data: null, subject: listName(list) };
  if (change.op === "set_list") return done({ ...list, texts: setWords(list.texts, change.texts) });
  if (change.op === "hide_list") {
    const { off: _, ...on } = list;
    return done(change.hidden ? { ...on, off: true } : on);
  }
  const { entries, entry } = editEntries(list.entries, change, change.newId, i);
  return done({ ...list, entries }, firstWord(entry.texts, listMainField(list.type)) ?? listName(list));
}
