import type { BusinessProfile, BusinessProfileView, BusinessText, Locale } from "@pagewell/schemas";
import { asList, changedKeys, clean, type Data, type DataField, pathLabel, same } from "../forms/data-fields";
import { type Clash, clashLine, onTopOf } from "../forms/on-top-of";

// The profile as a form (ADR 0073): one group of inputs per language, and one for the documents.

export const TEXT_FIELDS: readonly (DataField & { key: keyof BusinessText })[] = [
  { key: "about", label: "About the business", kind: "area", max: 2000 },
  {
    key: "offers",
    label: "Offers",
    kind: "entries",
    one: "Offer",
    fields: [
      { key: "name", label: "Name", kind: "text", max: 120 },
      { key: "price", label: "Price", kind: "text", max: 40 },
      { key: "note", label: "Note", kind: "text", max: 300 },
    ],
  },
  { key: "audience", label: "Customers", kind: "area", max: 1000 },
  {
    key: "places",
    label: "Places",
    kind: "entries",
    one: "Place",
    fields: [
      { key: "name", label: "Name", kind: "text", max: 120 },
      { key: "address", label: "Address", kind: "text", max: 300 },
      { key: "hours", label: "Opening hours", kind: "area", max: 300 },
    ],
  },
  { key: "goals", label: "Goals", kind: "lines" },
  { key: "tone", label: "Tone of voice", kind: "lines" },
  { key: "say", label: "Words to use", kind: "lines" },
  { key: "neverSay", label: "Words to never use", kind: "lines" },
  { key: "example", label: "Example text", kind: "area", max: 1000 },
  { key: "askFirst", label: "The AI asks you first about", kind: "area", max: 1000 },
  { key: "rules", label: "Standing notes for the AI", kind: "area", max: 2000 },
];

/** The group of the documents, which have no language. */
export const DOCUMENTS = "documents";
export const DOCUMENT_FIELDS: readonly DataField[] = [
  {
    key: DOCUMENTS,
    label: "Documents",
    kind: "entries",
    one: "Document",
    fields: [
      { key: "title", label: "Title", kind: "text", max: 120 },
      { key: "text", label: "Text", kind: "area", max: 8000 },
    ],
  },
];

/** The inputs per group: a language, or `DOCUMENTS`. */
export type ProfileForm = Record<string, Data>;

/** What a person changes by hand: the draft while one waits, else the live profile. */
export const editedProfile = (view: BusinessProfileView): BusinessProfile => view.draft ?? view.live;

/** Changes with every save of the profile that the form holds. */
export const stampOf = (view: BusinessProfileView): string => view.draftUpdatedAt ?? view.liveUpdatedAt ?? "";

/** Every language of the site, and any other the profile has words in. */
export function profileForm(profile: BusinessProfile, locales: readonly Locale[]): ProfileForm {
  const empty = Object.fromEntries(locales.map((locale) => [locale, {}]));
  const texts = profile.texts.map(({ locale, ...text }) => [locale, text]);
  return { ...empty, ...Object.fromEntries(texts), [DOCUMENTS]: { documents: profile.documents } };
}

const groupsOf = (...forms: ProfileForm[]) => [...new Set(forms.flatMap((form) => Object.keys(form)))];

type Part = { group: string; key: string };
const changedParts = (before: ProfileForm, after: ProfileForm): Part[] =>
  groupsOf(before, after).flatMap((group) =>
    changedKeys(before[group] ?? {}, after[group] ?? {}).map((key) => ({ group, key })),
  );

export const hasChanges = (before: ProfileForm, after: ProfileForm) => changedParts(before, after).length > 0;

const documentsIn = (data: Data = {}) => asList<Data>(data[DOCUMENTS]);
const titleOf = (doc: Data) => String(doc.title ?? "").trim();
const byTitle = (docs: Data[], title: string) => docs.find((doc) => titleOf(doc) === title);

/**
 * `onTopOf` for the documents, one by one (the title names one): the newer ones, without those this
 * person removed, and with those they added or changed.
 */
function documentsOnTopOf(newer: Data[], before: Data[], mine: Data[]): { data: Data; both: Clash[] } {
  const typed = mine.filter((doc) => !same(doc, byTitle(before, titleOf(doc))));
  const gone = before.filter((doc) => !byTitle(mine, titleOf(doc)));
  const inPlace = newer.flatMap((doc) => {
    const title = titleOf(doc);
    if (byTitle(gone, title)) return [];
    return byTitle(typed, title) ? typed.filter((t) => titleOf(t) === title) : [doc];
  });
  const added = typed.filter((doc) => !byTitle(newer, titleOf(doc)));
  const documents = [...inPlace, ...added];
  const both = [...typed, ...gone].map(titleOf).flatMap((title): Clash[] => {
    const theirs = byTitle(newer, title);
    const own = byTitle(mine, title);
    if (same(theirs, byTitle(before, title)) || same(theirs, own)) return [];
    const place = documents.findIndex((doc) => titleOf(doc) === title);
    // A document this person removed has no place in the form any more.
    if (place < 0) return [{ path: [DOCUMENTS], theirs: [theirs], mine: [] }];
    return [{ path: [DOCUMENTS, String(place)], theirs, mine: own }];
  });
  return { data: { [DOCUMENTS]: documents }, both };
}

/** A part of the profile both sides changed. */
export type ProfileClash = Clash & { group: string };

/** The newer profile with the parts, and the documents, this person changed on top. */
export function profileOnTopOf(newer: ProfileForm, before: ProfileForm, mine: ProfileForm) {
  const form: ProfileForm = {};
  const both: ProfileClash[] = [];
  for (const group of groupsOf(newer, before, mine)) {
    const merged =
      group === DOCUMENTS
        ? documentsOnTopOf(documentsIn(newer[group]), documentsIn(before[group]), documentsIn(mine[group]))
        : onTopOf(newer[group] ?? {}, before[group] ?? {}, mine[group] ?? {});
    form[group] = merged.data;
    both.push(...merged.both.map((clash) => ({ group, ...clash })));
  }
  return { form, both };
}

/** The whole live profile to save. */
export function liveBody(form: ProfileForm): BusinessProfile {
  const texts = Object.entries(form)
    .filter(([group]) => group !== DOCUMENTS)
    .map(([locale, text]) => ({ locale, ...clean(text) }))
    .filter((text) => Object.keys(text).length > 1);
  return { texts, documents: asList(clean(form[DOCUMENTS] ?? {}).documents) } as BusinessProfile;
}

/**
 * Only the changed parts of a draft: the server lays them over it. A part left empty is sent as empty,
 * because one that is left out stays.
 */
export function draftBody(before: ProfileForm, form: ProfileForm): BusinessProfile {
  const texts = new Map<string, Data>();
  for (const { group, key } of changedParts(before, form)) {
    if (group === DOCUMENTS) continue;
    const field = TEXT_FIELDS.find((f) => f.key === key);
    const empty = field?.kind === "entries" || field?.kind === "lines" ? [] : "";
    const value = clean(form[group] ?? {})[key] ?? empty;
    texts.set(group, { ...texts.get(group), [key]: value });
  }
  const { documents } = liveBody(form);
  const old = new Set(liveBody(before).documents.map((d) => JSON.stringify(d)));
  return {
    texts: [...texts].map(([locale, text]) => ({ locale, ...text })),
    documents: documents.filter((d) => !old.has(JSON.stringify(d))),
  } as BusinessProfile;
}

/** The titles that are gone from the form: the server adds and replaces documents of a draft, never removes one. */
export function goneDocuments(before: ProfileForm, form: ProfileForm): string[] {
  const titles = new Set(liveBody(form).documents.map((d) => d.title));
  return liveBody(before).documents.flatMap((d) => (titles.has(d.title) ? [] : [d.title]));
}

const fieldsOf = (group: string) => (group === DOCUMENTS ? DOCUMENT_FIELDS : TEXT_FIELDS);

/** What the newer profile has where both sides changed it: "Persian: Offer 2, Name: the newer one is …". */
export function profileClashLine(
  { group, ...clash }: ProfileClash,
  languageName: (locale: string) => string,
): string {
  const line = clashLine(fieldsOf(group), clash);
  return group === DOCUMENTS ? line : `${languageName(group)}: ${line}`;
}

/** Where the server found a problem, as "Offer 2, Name (Persian)". `sent`: the profile it checked. */
export function problemPlace(
  path: string,
  sent: BusinessProfile,
  languageName: (locale: string) => string,
): string {
  const [list = "", ...place] = path.replace(/^part\./, "").split(".");
  if (list !== "texts") return pathLabel(DOCUMENT_FIELDS, [list, ...place]);
  const [index, ...rest] = place;
  const text = sent.texts[Number(index)];
  return text ? `${pathLabel(TEXT_FIELDS, rest)} (${languageName(text.locale)})` : "";
}
