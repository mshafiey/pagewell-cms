import { z } from "zod";
import { emailText } from "./block-parts.js";
import { IdSchema, type Locale, LocaleSchema, multilineText, optionalText, perLocale } from "./common.js";
import { MenuTargetSchema } from "./menu.js";

// Lists: prices, hours, people ... are content with a place of their own. A section shows one by its id
// (`listId`), so the same list can be on many pages.

/** Lists on one website, and entries in one list. */
export const LISTS_MAX = 20;
export const LIST_ENTRIES_MAX = 100;
/** As long as a section's heading: the name is the heading. */
export const LIST_NAME_MAX = 160;

/** The words of an entry, per type. The first field names the entry: it is needed in at least one language. */
export const LIST_WORDS = {
  prices: {
    name: optionalText(80),
    price: optionalText(30),
    text: multilineText(300),
    diet: optionalText(80),
    allergens: optionalText(120),
  },
  hours: { days: optionalText(80), hours: optionalText(80), note: multilineText(300) },
  people: { name: optionalText(80), role: optionalText(80) },
  questions: { question: optionalText(200), answer: multilineText(2000) },
  numbers: { value: optionalText(20), label: optionalText(60) },
  timeline: { when: optionalText(30), title: optionalText(120), body: multilineText(500) },
  steps: { title: optionalText(120), body: multilineText(500) },
  reviews: { quote: multilineText(600), author: optionalText(80), role: optionalText(80) },
} as const;
export type ListType = keyof typeof LIST_WORDS;
export const LIST_TYPES = Object.keys(LIST_WORDS) as [ListType, ...ListType[]];
export const ListTypeSchema = z.enum(LIST_TYPES);

/** The field that names an entry of this type. */
export const listMainField = (type: ListType) => Object.keys(LIST_WORDS[type])[0] as string;

type WithTexts = { texts: Record<string, unknown>[] };
const hasWord = (field: string) => (v: WithTexts) => v.texts.some((t) => Boolean(t[field]));

/** What is the same in every language. */
const entryFields = {
  mediaId: IdSchema.optional(),
  /** What opens when a visitor taps the entry. */
  target: MenuTargetSchema.optional(),
  email: emailText,
  stars: z.number().int().min(1).max(5).optional(),
};

function list<T extends ListType>(type: T) {
  const words = z.strictObject({
    locale: LocaleSchema,
    ...LIST_WORDS[type],
    group: optionalText(40),
    /** The hint of the link, for screen readers too. */
    linkLabel: optionalText(60),
  });
  const main = listMainField(type);
  const entry = z
    .strictObject({
      id: IdSchema,
      hidden: z.literal(true).optional(),
      ...entryFields,
      texts: perLocale(words),
    })
    .refine(hasWord(main), `Write the field "${main}" in at least one language`);
  return z.strictObject({
    type: z.literal(type),
    /** Switched off: visitors do not see it anywhere. */
    off: z.literal(true).optional(),
    texts: perLocale(
      z.strictObject({ locale: LocaleSchema, name: optionalText(LIST_NAME_MAX), text: multilineText(300) }),
    ),
    entries: z
      .array(entry)
      .max(LIST_ENTRIES_MAX, `At most ${LIST_ENTRIES_MAX} entries in one list`)
      .refine((all) => new Set(all.map((e) => e.id)).size === all.length, "Duplicate entry id"),
  });
}

type Words = { locale: Locale } & Record<string, string | undefined>;

/**
 * The words in this language. Where one is missing, the main language's; a text that was never written in the main
 * language (`named` is empty there) shows the first language that has it. Other languages are never mixed in.
 */
export function listWordsIn(
  texts: readonly object[],
  named: string,
  { locale, defaultLocale }: { locale: Locale; defaultLocale: Locale },
): Record<string, string> {
  const all = texts as Words[];
  const written = all.filter((t) => t[named]);
  const base = written.find((t) => t.locale === defaultLocale) ?? written[0];
  const own = all.find((t) => t.locale === locale);
  const out: Record<string, string> = {};
  for (const { locale: _, ...words } of [base, own].filter((t) => t !== undefined))
    for (const [field, word] of Object.entries(words)) if (word) out[field] = word;
  return out;
}

/** The list's name as visitors read it in this language: its own, else the main language's ("" = none). */
export const listNameIn = (texts: readonly object[], locale: Locale, defaultLocale: Locale): string =>
  listWordsIn(texts, "name", { locale, defaultLocale }).name ?? "";

const named = hasWord("name");
export const ListSchema = z
  .discriminatedUnion("type", [
    list("prices"),
    list("hours"),
    list("people"),
    list("questions"),
    list("numbers"),
    list("timeline"),
    list("steps"),
    list("reviews"),
  ])
  .refine(named, "Give the list a name in at least one language");
export type List = z.infer<typeof ListSchema>;

// ---- The changes of the test preview -----------------------------------------------------------------------

const listRef = { list: IdSchema.describe("The list's id") };
const entryRef = { ...listRef, entry: IdSchema.describe("The entry's id") };
const newId = IdSchema.optional().describe("A new id, when later changes of the same call need it");

/** Words by language, e.g. `{ en: { name: "Prices" } }`. The list's schema checks the fields afterwards. */
const wordsInput = z
  .partialRecord(LocaleSchema, z.record(z.string().regex(/^[a-zA-Z]{1,30}$/), z.string().max(2000)))
  .describe('By language. Only the sent fields change; "" empties a field');
const entryInput = {
  mediaId: IdSchema.nullable().optional(),
  target: MenuTargetSchema.nullable().optional(),
  email: entryFields.email.nullable(),
  stars: entryFields.stars.nullable(),
};

export const LIST_CHANGES = [
  z.strictObject({ op: z.literal("add_list"), id: newId, type: ListTypeSchema, texts: wordsInput }),
  z.strictObject({ op: z.literal("set_list"), ...listRef, texts: wordsInput }),
  z.strictObject({ op: z.literal("hide_list"), ...listRef, hidden: z.boolean() }),
  z.strictObject({ op: z.literal("copy_list"), ...listRef, id: newId }),
  z.strictObject({ op: z.literal("remove_list"), ...listRef }),
  z.strictObject({
    op: z.literal("add_list_entry"),
    ...listRef,
    id: newId,
    texts: wordsInput,
    ...entryInput,
    after: IdSchema.nullable().optional().describe("Put it after this entry; null = first; left out = last"),
  }),
  z.strictObject({
    op: z.literal("set_list_entry"),
    ...entryRef,
    texts: wordsInput.optional(),
    ...entryInput,
  }),
  z.strictObject({ op: z.literal("hide_list_entry"), ...entryRef, hidden: z.boolean() }),
  z.strictObject({ op: z.literal("copy_list_entry"), ...entryRef, id: newId }),
  z.strictObject({
    op: z.literal("move_list_entry"),
    ...entryRef,
    after: IdSchema.nullable().describe("Put it after this entry; null = first"),
  }),
  z.strictObject({ op: z.literal("remove_list_entry"), ...entryRef }),
] as const;

/** A list as the overview shows it, with the changes of the test preview. */
export type ListSummary = {
  id: string;
  type: ListType;
  texts: List["texts"];
  off: boolean;
  entries: number;
  /** Where a section shows it: a page id, or `front` for the front page (`title` null). `draft`: visitors do not see it yet. */
  usedOn: { page: string; title: string | null; draft?: true }[];
};
