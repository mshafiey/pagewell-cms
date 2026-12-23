import { LIST_WORDS, type List, type ListType, type Locale, type SiteChange } from "@pagewell/schemas";
import { languageLabel, siteLocales } from "../../shared/site-languages";

// The plain words of the Lists screen (31.6), and what it reads out of a list. The fields come from `LIST_WORDS`.

export interface ListLabels {
  name: string;
  /** What one entry is called. */
  one: string;
  newList: string;
  /** Shown when there is no list of this kind. */
  none: string;
  /** Buttons and titles for one entry. */
  add: string;
  change: string;
  /** An example for the list's name. */
  example: string;
}

export const LIST_LABELS: Record<ListType, ListLabels> = {
  prices: {
    name: "Price list",
    one: "Price",
    newList: "New price list",
    none: "No price list yet",
    add: "Add price",
    change: "Change price",
    example: "Our menu",
  },
  hours: {
    name: "Opening hours",
    one: "Opening time",
    newList: "New opening hours",
    none: "No opening hours yet",
    add: "Add opening time",
    change: "Change opening time",
    example: "Opening hours",
  },
  reviews: {
    name: "Reviews",
    one: "Review",
    newList: "New reviews",
    none: "No reviews yet",
    add: "Add review",
    change: "Change review",
    example: "What our guests say",
  },
  people: {
    name: "People",
    one: "Person",
    newList: "New people list",
    none: "No people yet",
    add: "Add person",
    change: "Change person",
    example: "The people here",
  },
  numbers: {
    name: "Numbers",
    one: "Number",
    newList: "New numbers",
    none: "No numbers yet",
    add: "Add number",
    change: "Change number",
    example: "In numbers",
  },
  steps: {
    name: "Steps",
    one: "Step",
    newList: "New steps",
    none: "No steps yet",
    add: "Add step",
    change: "Change step",
    example: "How it works",
  },
  questions: {
    name: "Questions",
    one: "Question",
    newList: "New questions",
    none: "No questions yet",
    add: "Add question",
    change: "Change question",
    example: "Good to know",
  },
  timeline: {
    name: "Timeline",
    one: "Moment",
    newList: "New timeline",
    none: "No timeline yet",
    add: "Add moment",
    change: "Change moment",
    example: "Our way here",
  },
};
export const LIST_KINDS = Object.keys(LIST_LABELS) as ListType[];

/** Whole sentences with a value in them. */
export const LIST_TEXT = {
  entries: (n: number) => (n === 0 ? "Still empty" : n === 1 ? "1 entry" : `${n} entries`),
  shownOn: (places: string) => (places ? `Shown on: ${places}` : "Not on a page yet."),
  frontPage: "Front page",
  draft: (page: string) => `${page} (draft)`,
  deleteList: (name: string) =>
    `Delete “${name}” with all its entries? Undo brings it back until you press Apply.`,
  deleteShownList: (name: string, places: string) =>
    `Delete “${name}” with all its entries? It is shown on: ${places}. Undo brings it back until you press Apply.`,
};

export interface WordField {
  key: string;
  label: string;
  example?: string;
  long?: boolean;
}
/** What the form asks. The first two are the entry itself; `more` is there for those who need it. */
/** The kinds whose entries are drawn with a link. */
export const LINKED_LISTS: ReadonlySet<string> = new Set(["prices", "people", "timeline", "steps"]);

export const ENTRY_FIELDS: Record<ListType, { main: [WordField, WordField]; more: WordField[] }> = {
  prices: {
    main: [
      { key: "name", label: "What", example: "Espresso" },
      { key: "price", label: "Price", example: "2.40 €" },
    ],
    more: [
      { key: "group", label: "Group", example: "Drinks" },
      { key: "text", label: "Short text", long: true },
      { key: "diet", label: "Diet", example: "vegan" },
      { key: "allergens", label: "Allergens", example: "milk, nuts" },
    ],
  },
  hours: {
    main: [
      { key: "days", label: "Days", example: "Monday to Friday" },
      { key: "hours", label: "Hours", example: "9:00 to 17:00" },
    ],
    more: [{ key: "note", label: "Note", long: true }],
  },
  reviews: {
    main: [
      { key: "quote", label: "Their words", example: "Only real words from real customers", long: true },
      { key: "author", label: "Who said it", example: "Name of the customer" },
    ],
    more: [{ key: "role", label: "Who they are", example: "Guest since 2019" }],
  },
  people: {
    main: [
      { key: "name", label: "Name", example: "Anna" },
      { key: "role", label: "What they do", example: "Runs the counter" },
    ],
    more: [],
  },
  numbers: {
    main: [
      { key: "value", label: "Number", example: "25" },
      { key: "label", label: "What it counts", example: "years open" },
    ],
    more: [],
  },
  steps: {
    main: [
      { key: "title", label: "Step", example: "Ask us" },
      { key: "body", label: "Explain it", example: "Call or write", long: true },
    ],
    more: [],
  },
  questions: {
    main: [
      { key: "question", label: "Question", example: "Can I book a table?" },
      { key: "answer", label: "Answer", example: "Yes, call us.", long: true },
    ],
    more: [],
  },
  timeline: {
    main: [
      { key: "when", label: "Year", example: "1998" },
      { key: "title", label: "What happened", example: "We opened" },
    ],
    more: [{ key: "body", label: "More about it", long: true }],
  },
};

/** The most characters the server takes (`LIST_WORDS`; the group is the same for every type). */
export function maxLength(type: ListType, field: string): number {
  const words = LIST_WORDS[type] as Record<string, { unwrap(): { maxLength: number | null } } | undefined>;
  return words[field]?.unwrap().maxLength ?? 40;
}

export type Entry = List["entries"][number];
type Words = { locale: Locale } & Record<string, string | undefined>;
type Texts = { texts: readonly object[] };

/** One word field in one language, "" when it is empty. */
export const wordIn = (item: Texts, locale: Locale, field: string): string =>
  (item.texts as Words[]).find((t) => t.locale === locale)?.[field] ?? "";

/** The field in the site's main language, else in the next one that has it. */
export function word(item: Texts, field: string): string {
  const locales = [...siteLocales(), ...(item.texts as Words[]).map((t) => t.locale)];
  return locales.map((l) => wordIn(item, l, field)).find(Boolean) ?? "";
}

/** The site languages in which one of the two main fields is empty, by their own names. */
export function missingLanguages(type: ListType, entry: Entry): string {
  const { main } = ENTRY_FIELDS[type];
  return siteLocales()
    .filter((l) => main.some((f) => !wordIn(entry, l, f.key)))
    .map(languageLabel)
    .join(", ");
}

/** Entries with `search` in any of their words, in any language. */
export function findEntries(entries: readonly Entry[], search: string): Entry[] {
  const wanted = search.trim().toLocaleLowerCase();
  const wordsOf = (e: Entry) =>
    (e.texts as Words[]).flatMap(({ locale: _, ...words }) => Object.values(words)).join(" ");
  return entries.filter((e) => wordsOf(e).toLocaleLowerCase().includes(wanted));
}

/** The `after` of a move by one place: null = first. */
export function afterFor(entries: readonly Entry[], index: number, step: -1 | 1): string | null {
  const others = entries.filter((_, i) => i !== index);
  return others[index + step - 1]?.id ?? null;
}

export type EntryValues = Omit<Extract<SiteChange, { op: "set_list_entry" }>, "op" | "list" | "entry">;
export type TextsInput = Extract<SiteChange, { op: "set_list" }>["texts"];
/** True when this field has a word in one of the languages. */
export const hasWord = (texts: TextsInput, field: string) =>
  Object.values(texts).some((words) => words?.[field]?.trim());
